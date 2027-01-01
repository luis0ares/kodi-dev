import { describe, expect, it } from 'vitest';
import { sample } from './helpers/sample.js';
import { hasComment, readBlocks, stripComments } from '../src/templates/markdown.js';
import { parseArtifact } from '../src/templates/parse.js';
import { allTemplateDefs, templateDef, type TemplateDef } from '../src/templates/registry.js';
import { renderArtifact, renderFrontMatter } from '../src/templates/render.js';
import { isOldSubTaskTable, ticketLayout } from '../src/templates/ticket.js';
import { readTemplate, scaffold } from '../src/templates/scaffold.js';

type Doc = {
  frontMatter: Record<string, unknown>;
  skeleton: Record<string, string>;
  sections: Record<string, unknown>;
};

const label = (def: TemplateDef) => `${def.artifact}/${def.type}`;
const defs = [...allTemplateDefs('local'), templateDef('ticket', 'task', 'azure')];
const read = (text: string, def: TemplateDef) => {
  const { frontMatter, skeleton, sections, issues, found } = parseArtifact(text, def);
  return { doc: { frontMatter, skeleton, sections }, issues, found };
};

describe('every template', () => {
  it('there are fifteen, one per artifact type', () => {
    expect(allTemplateDefs().map(label)).toEqual([
      'hld/feature',
      'hld/module',
      'prd/feature',
      'prd/module',
      'prd/epic',
      'prd/product',
      'prd/enhancement',
      'prd/integration',
      'prd/general',
      'fdd/feature',
      'fdd/module',
      'fdd/integration',
      'fdd/general',
      'adr/full',
      'adr/lightweight',
      'ticket/task',
    ]);
    expect(new Set(allTemplateDefs().map((d) => d.template)).size).toBe(15);
  });

  // With Azure DevOps a ticket has no template of its own: it is the same file without
  // the status, and a ticket is rendered from its draft, never scaffolded.
  const cases = defs.map((def, i) => {
    const azure = i === defs.length - 1;
    return [azure ? `${label(def)} (azure)` : label(def), def, !azure] as const;
  });

  describe.each(cases)('%s', (_name, def, fromTemplate) => {
    const complete = def.schema('complete');
    const filled = sample(complete) as Doc;
    const empty = scaffold(def, filled.frontMatter);

    it('has a sample its complete schema accepts', () => {
      const result = complete.safeParse(filled);
      expect(result.success ? [] : result.error.issues).toEqual([]);
    });

    it('scaffolds with the generated front matter, the name as title and no comment', () => {
      expect(hasComment(readTemplate(def))).toBe(true);
      expect(hasComment(empty)).toBe(false);
      expect(empty.startsWith(renderFrontMatter(filled.frontMatter, def.frontMatterFields))).toBe(
        true,
      );
      expect(empty).toContain(`\n# ${String(filled.frontMatter.name)}\n`);
      expect(empty).not.toContain('{name}');
    });

    it.runIf(fromTemplate)('scaffold → parse → render gives the scaffold back', () => {
      const { doc, issues, found } = read(empty, def);
      expect(issues).toEqual([]);
      expect(found.map((f) => f.heading)).toEqual(Object.values(def.headings));
      expect(found.map((f) => f.number)).toEqual(found.map((_, i) => i + 1));
      expect(renderArtifact(doc as Doc, def, def.frontMatterFields)).toBe(empty);
    });

    it.skipIf(def.artifact === 'ticket')('the scaffold is a valid draft', () => {
      const result = def.schema('draft').safeParse(read(empty, def).doc);
      expect(result.success ? [] : result.error.issues).toEqual([]);
    });

    it('filled → render → parse gives the document back, and renders the same again', () => {
      const text = renderArtifact(filled, def, def.frontMatterFields);
      const { doc, issues } = read(text, def);
      expect(issues).toEqual([]);
      expect(doc).toEqual(filled);
      expect(renderArtifact(doc as Doc, def, def.frontMatterFields)).toBe(text);
    });

    it('keeps a section written as N/A', () => {
      const field = Object.keys(def.headings)[0];
      const doc = {
        ...filled,
        sections: { ...filled.sections, [field]: { notApplicable: 'covered elsewhere' } },
      };
      const text = renderArtifact(doc, def, def.frontMatterFields);
      expect(text).toContain('- N/A: covered elsewhere');
      expect(read(text, def).doc).toEqual(doc);
    });
  });
});

describe('the links and the reason of a document', () => {
  const linked = allTemplateDefs().filter((d) => ['prd', 'fdd', 'adr'].includes(d.artifact));
  const optional = ['supersedes', 'amended_by', 'amends', 'deprecated_reason'];

  it.each(linked.map((d) => [label(d), d] as const))('%s', (_name, def) => {
    const id = `${def.artifact.toUpperCase()}-0002`;
    const accepts = (over: object) => {
      const doc = sample(def.schema('complete')) as Doc;
      for (const key of optional) delete doc.frontMatter[key];
      Object.assign(doc.frontMatter, over);
      return def.schema('complete').safeParse(doc).success;
    };
    expect(def.frontMatterFields.slice(-5)).toEqual(['superseded_by', ...optional]);
    expect(accepts({})).toBe(true);
    for (const status of ['approved', 'amended', 'superseded']) {
      expect(accepts({ status, superseded_by: id }), status).toBe(true);
    }
    for (const status of ['draft', 'review', 'deprecated']) {
      expect(accepts({ status, superseded_by: id }), status).toBe(false);
    }
    expect(accepts({ status: 'deprecated', deprecated_reason: 'Nobody used it' })).toBe(true);
    for (const deprecated_reason of ['', 'One\nTwo', 'x'.repeat(301)]) {
      expect(accepts({ status: 'deprecated', deprecated_reason })).toBe(false);
    }
    expect(accepts({ supersedes: [] })).toBe(false);
    expect(accepts({ amends: 'HLD-0001' })).toBe(false);
  });

  it('an HLD has none of them, and keeps its two statuses', () => {
    const def = templateDef('hld', 'feature');
    expect(def.frontMatterFields.at(-1)).toBe('open_questions');
    const doc = sample(def.schema('complete')) as Doc;
    for (const status of ['review', 'amended', 'superseded', 'deprecated']) {
      doc.frontMatter.status = status;
      expect(def.schema('complete').safeParse(doc).success, status).toBe(false);
    }
  });
});

describe('repeating blocks', () => {
  it('reads one block per use case, by its ### heading', () => {
    const def = templateDef('fdd', 'feature');
    const filled = sample(def.schema('complete')) as Doc;
    const one = (filled.sections.useCases as Array<Record<string, unknown>>)[0];
    const doc = {
      ...filled,
      sections: {
        ...filled.sections,
        useCases: [one, { ...one, id: 'UC-02', name: 'Second case' }],
      },
    };
    const text = renderArtifact(doc, def, def.frontMatterFields);
    expect(text).toContain('### UC-01: Sample text');
    expect(text).toContain('### UC-02: Second case');
    expect(read(text, def).doc).toEqual(doc);
  });

  it('reads the acceptance criteria of each user story under its own heading', () => {
    const def = templateDef('prd', 'feature');
    const filled = sample(def.schema('complete')) as Doc;
    const story = (
      filled.sections.userStoriesAndAcceptanceCriteria as Array<Record<string, unknown>>
    )[0];
    const doc = {
      ...filled,
      sections: {
        ...filled.sections,
        userStoriesAndAcceptanceCriteria: [story, { ...story, id: 'US-02' }],
      },
    };
    const text = renderArtifact(doc, def, def.frontMatterFields);
    expect(text).toContain('### US-02 Acceptance Criteria');
    expect(read(text, def).doc).toEqual(doc);
  });

  it('reads one block per ADR option, in order', () => {
    const def = templateDef('adr', 'full');
    const filled = sample(def.schema('draft')) as Doc;
    const doc = {
      ...filled,
      sections: {
        ...filled.sections,
        prosAndConsOfTheOptions: ['Queue', 'Cron'].map((option) => ({
          option,
          arguments: [{ argument: 'Simple', type: 'good' }],
        })),
      },
    };
    const text = renderArtifact(doc, def, def.frontMatterFields);
    expect(text.indexOf('### Queue')).toBeLessThan(text.indexOf('### Cron'));
    expect(read(text, def).doc).toEqual(doc);
  });

  it('reports a block the section does not expect', () => {
    const def = templateDef('fdd', 'feature');
    const filled = sample(def.schema('complete')) as Doc;
    const text = renderArtifact(filled, def, def.frontMatterFields).replace(
      '### UC-01: Sample text',
      '### Login',
    );
    expect(read(text, def).issues).toEqual([
      'Use Cases: "### Login" is not a heading this section expects',
    ]);
  });
});

describe('a ticket', () => {
  it('carries no status with Azure DevOps, for the ticket or its sub tasks', () => {
    const azure = templateDef('ticket', 'task', 'azure');
    const text = renderArtifact(
      sample(azure.schema('complete')) as Doc,
      azure,
      azure.frontMatterFields,
    );
    expect(text).not.toMatch(/^status:/m);
    expect(text).toContain('| ID | Sub task | Depends on | Work item | Notes |');
    expect(text).toContain('\nazure:\n  work_item: 1\n  pr: Sample text\n---\n');

    const local = templateDef('ticket', 'task', 'local');
    const localText = renderArtifact(
      sample(local.schema('complete')) as Doc,
      local,
      local.frontMatterFields,
    );
    expect(localText).toMatch(/^status: Pending$/m);
    expect(localText).toContain('| ID | Sub task | Depends on | Status | Notes |');
  });

  it('writes a promoted sub task as "promoted to" the new ticket', () => {
    const def = templateDef('ticket', 'task', 'local');
    const filled = sample(def.schema('complete')) as Doc;
    const doc = {
      ...filled,
      frontMatter: { ...filled.frontMatter, depends_on: ['TASK-0002'] },
      sections: {
        ...filled.sections,
        subTasks: [
          { id: 'ST-01', subTask: 'Split', dependsOn: [], status: { promotedTo: 'TASK-0002' } },
        ],
      },
    };
    expect(def.schema('complete').safeParse(doc).success).toBe(true);
    const text = renderArtifact(doc, def, def.frontMatterFields);
    expect(text).toContain('| ST-01 | Split | none | promoted to TASK-0002 |  |');
    expect(read(text, def).doc).toEqual(doc);
  });
});

describe.each(['local', 'azure'] as const)('the sub task table of a ticket (%s)', (provider) => {
  const def = templateDef('ticket', 'task', provider);
  const state = (n: number) => (provider === 'local' ? { status: 'todo' } : { workItem: n });
  const withRows = (subTasks: unknown[]): Doc => {
    const filled = sample(def.schema('complete')) as Doc;
    return { ...filled, sections: { ...filled.sections, subTasks } };
  };

  it('writes what each sub task depends on, separated by commas, or none', () => {
    const doc = withRows([
      { id: 'ST-01', subTask: 'One', dependsOn: [], ...state(1) },
      { id: 'ST-02', subTask: 'Two', dependsOn: ['ST-01'], ...state(2) },
      { id: 'ST-03', subTask: 'Three', dependsOn: ['ST-01', 'ST-02'], ...state(3) },
    ]);
    const text = renderArtifact(doc, def, def.frontMatterFields);
    expect(text).toContain('| ST-01 | One | none |');
    expect(text).toContain('| ST-02 | Two | ST-01 |');
    expect(text).toContain('| ST-03 | Three | ST-01, ST-02 |');
    expect(read(text, def)).toMatchObject({ doc, issues: [] });
    expect(isOldSubTaskTable(parseArtifact(text, def).blocks.subTasks)).toBe(false);
  });

  it('reads a table without the column, each row in its place, and reports nothing', () => {
    const old = { ...def, layout: ticketLayout(provider, true) };
    const doc = withRows([
      { id: 'ST-01', subTask: 'One', ...state(1), notes: 'src/one.ts' },
      { id: 'ST-02', subTask: 'Two', ...state(2) },
    ]);
    const text = renderArtifact(doc, old, def.frontMatterFields);
    expect(text).not.toContain('Depends on');
    const back = read(text, def);
    expect(back).toMatchObject({ doc, issues: [] });
    expect(back.doc.sections).toEqual(doc.sections);
    expect(def.schema('complete').safeParse(back.doc).success).toBe(true);
    expect(isOldSubTaskTable(parseArtifact(text, def).blocks.subTasks)).toBe(true);
  });

  it('refuses a cell left empty, and a table that lacks another column', () => {
    const doc = withRows([{ id: 'ST-01', subTask: 'One', dependsOn: [], ...state(1) }]);
    const text = renderArtifact(doc, def, def.frontMatterFields);
    const empty = read(text.replace('| One | none |', '| One |  |'), def);
    expect(def.schema('complete').safeParse(empty.doc).success).toBe(false);
    const short = read(
      text.replace(/\| Notes \|\n\|---/, '|\n').replace(/(\| ST-01 .*)\|  \|$/m, '$1|'),
      def,
    );
    expect(short.issues).toEqual([expect.stringMatching(/^Sub Tasks: the table has 4 columns/)]);
  });
});

describe('the front matter block', () => {
  it('writes lists one item per line, an empty list as [], an unset value as a bare key', () => {
    expect(
      renderFrontMatter(
        { id: 'ADR-0001', open_questions: 0, derived_from: ['HLD-0001'], superseded_by: null },
        ['id', 'open_questions', 'derived_from', 'related_adrs', 'superseded_by'],
      ),
    ).toBe(
      '---\nid: ADR-0001\nopen_questions: 0\nderived_from:\n  - HLD-0001\nsuperseded_by:\n---\n',
    );
    expect(renderFrontMatter({ related_adrs: [] }, ['related_adrs'])).toBe(
      '---\nrelated_adrs: []\n---\n',
    );
  });

  it('quotes a name plain YAML would misread', () => {
    const def = templateDef('hld', 'feature');
    const filled = sample(def.schema('complete')) as Doc;
    for (const name of ['Billing: invoices', '#1 priority', 'yes', '2026', 'It\'s "quoted"']) {
      const doc = { ...filled, frontMatter: { ...filled.frontMatter, name } };
      const text = renderArtifact(doc, def, def.frontMatterFields);
      expect(read(text, def).doc.frontMatter).toEqual(doc.frontMatter);
    }
  });
});

describe('markdown', () => {
  it('strips every comment but leaves code fences alone', () => {
    const text = '<!-- a\nb -->\n\n# T\n\n<!-- c -->\n\n```mermaid\n%% <!-- kept -->\n```\n';
    expect(stripComments(text)).toBe('# T\n\n```mermaid\n%% <!-- kept -->\n```\n');
    expect(hasComment(stripComments(text))).toBe(false);
  });

  it('reads tables with escaped pipes and empty bullets', () => {
    expect(readBlocks('| a | b |\n|---|---|\n| x \\| y |  |\n\n- \n- one\n')).toEqual([
      { type: 'table', header: ['a', 'b'], rows: [['x | y', '']] },
      { type: 'bullets', items: ['', 'one'] },
    ]);
  });
});
