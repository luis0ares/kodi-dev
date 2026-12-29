import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { hasComment, readBlocks, stripComments } from '../src/templates/markdown.js';
import { parseArtifact } from '../src/templates/parse.js';
import { allTemplateDefs, templateDef, type TemplateDef } from '../src/templates/registry.js';
import { renderArtifact, renderFrontMatter } from '../src/templates/render.js';
import { readTemplate, scaffold } from '../src/templates/scaffold.js';

/** Strings tried, in order, for a string schema: free text first, then each ID shape. */
const CANDIDATES = [
  'Sample text',
  'We will do it',
  'sample-slug',
  'Ada Lovelace <ada@example.com>',
  '2026-12-27 14:30 (UTC-03:00)',
  ...['G', 'FR', 'NFR', 'US', 'UC', 'AF', 'BR', 'ST'].map((p) => `${p}-01`),
  ...['HLD', 'PRD', 'FDD', 'ADR', 'TASK'].map((p) => `${p}-0001`),
];

/** A value the schema accepts, built by walking it: one row per list, every cell filled. */
function sample(schema: z.ZodTypeAny): unknown {
  const def = schema._def;
  switch (def.typeName) {
    case z.ZodFirstPartyTypeKind.ZodString: {
      const hit = CANDIDATES.find((c) => schema.safeParse(c).success);
      if (hit === undefined) throw new Error('no candidate string fits a schema');
      return hit;
    }
    case z.ZodFirstPartyTypeKind.ZodNumber:
      return schema.safeParse(0).success ? 0 : 1;
    case z.ZodFirstPartyTypeKind.ZodBoolean:
      return true;
    case z.ZodFirstPartyTypeKind.ZodLiteral:
      return def.value;
    case z.ZodFirstPartyTypeKind.ZodEnum:
      return def.values[0];
    case z.ZodFirstPartyTypeKind.ZodNullable:
      return null;
    case z.ZodFirstPartyTypeKind.ZodOptional:
      return def.innerType._def.typeName === z.ZodFirstPartyTypeKind.ZodNever
        ? undefined
        : sample(def.innerType);
    case z.ZodFirstPartyTypeKind.ZodEffects:
      return sample(def.schema);
    case z.ZodFirstPartyTypeKind.ZodArray:
      return schema.safeParse([sample(def.type)]).success ? [sample(def.type)] : [];
    case z.ZodFirstPartyTypeKind.ZodUnion: {
      // A section is "N/A" or its content: take the content.
      const options = def.options as z.ZodTypeAny[];
      const content = options.find(
        (o) => !(o instanceof z.ZodObject && 'notApplicable' in o.shape),
      );
      return sample(content ?? options[0]);
    }
    case z.ZodFirstPartyTypeKind.ZodObject: {
      const shape = (schema as z.ZodObject<z.ZodRawShape>).shape;
      const out: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(shape)) {
        const v = sample(value);
        if (v !== undefined) out[key] = v;
      }
      // A diagram's kind is the first word of its code.
      if ('kind' in out && 'code' in out) out.code = `${String(out.kind)}\n    A --> B`;
      return out;
    }
    default:
      throw new Error(`sample: unhandled schema ${String(def.typeName)}`);
  }
}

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
    expect(text).toContain('| ID | Sub task | Notes |');

    const local = templateDef('ticket', 'task', 'local');
    const localText = renderArtifact(
      sample(local.schema('complete')) as Doc,
      local,
      local.frontMatterFields,
    );
    expect(localText).toMatch(/^status: Pending$/m);
    expect(localText).toContain('| ID | Sub task | Status | Notes |');
  });

  it('writes a promoted sub task as "promoted to" the new ticket', () => {
    const def = templateDef('ticket', 'task', 'local');
    const filled = sample(def.schema('complete')) as Doc;
    const doc = {
      ...filled,
      frontMatter: { ...filled.frontMatter, depends_on: ['TASK-0002'] },
      sections: {
        ...filled.sections,
        subTasks: [{ id: 'ST-01', subTask: 'Split', status: { promotedTo: 'TASK-0002' } }],
      },
    };
    expect(def.schema('complete').safeParse(doc).success).toBe(true);
    const text = renderArtifact(doc, def, def.frontMatterFields);
    expect(text).toContain('| ST-01 | Split | promoted to TASK-0002 |  |');
    expect(read(text, def).doc).toEqual(doc);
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
