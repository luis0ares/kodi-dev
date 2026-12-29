import { describe, expect, it } from 'vitest';
import {
  assertAzure,
  assertReadyForReview,
  assertSourcePublished,
  azureCreateArgs,
  azureListArgs,
  azureUpdateArgs,
  azureWorkItemAddArgs,
  azureWorkItemIds,
  azureWorkItemListArgs,
  handOffTickets,
  parseAzurePrList,
  parseLinkedWorkItems,
  prRefFrom,
  renderPrList,
  ticketsForPr,
} from '../src/commands/pr.js';
import {
  assertWithinBodyLimit,
  MAX_PR_BODY,
  PrSchema,
  renderPrHtml,
  renderPrMarkdown,
} from '../src/templates/pr.js';
import { azFileArg } from '../src/tmpfile.js';

function draft(over: Record<string, unknown> = {}) {
  return PrSchema.parse({
    title: 'Add dataset import',
    summary: 'Import a dataset from CSV.',
    typeOfChange: { feature: true },
    features: ['CSV upload'],
    relatedIssues: ['N/A'],
    testing: { unit: true },
    ...over,
  });
}

describe('pr template', () => {
  it('applies defaults and validates a minimal draft', () => {
    const pr = draft();
    expect(pr.fixes).toEqual([]);
    expect(pr.reviewers).toEqual([]);
    expect(pr.typeOfChange.feature).toBe(true);
    expect(pr.typeOfChange.refactor).toBe(false);
    expect(pr.testing.unit).toBe(true);
  });

  it('rejects a too-short title', () => {
    expect(
      PrSchema.safeParse({
        title: 'ab',
        summary: 'x',
        typeOfChange: { fix: true },
        testing: { na: true },
      }).success,
    ).toBe(false);
  });

  it('rejects a draft with no Type of Change checked', () => {
    const r = PrSchema.safeParse({
      title: 'A valid title',
      summary: 'x',
      typeOfChange: {},
      relatedIssues: ['N/A'],
      testing: { unit: true },
    });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => /Type of Change/.test(i.message))).toBe(true);
  });

  it('rejects a draft with no Testing option checked', () => {
    const r = PrSchema.safeParse({
      title: 'A valid title',
      summary: 'x',
      typeOfChange: { fix: true },
      relatedIssues: ['N/A'],
      testing: {},
    });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => /Testing/.test(i.message))).toBe(true);
  });

  it('rejects a draft with no Related Issues / Work Items entry', () => {
    const r = PrSchema.safeParse({
      title: 'A valid title',
      summary: 'x',
      typeOfChange: { fix: true },
      relatedIssues: [],
      testing: { na: true },
    });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => /Related Issues/.test(i.message))).toBe(true);
  });

  it('always renders every required section, in template order', () => {
    const md = renderPrMarkdown(draft());
    const order = [
      '## Summary',
      '## Type of Change',
      '## Included Changes',
      '### Features',
      '### Fixes',
      '### Improvements',
      '## Related Issues / Work Items',
      '## Testing',
      '## Checklist',
    ];
    let last = -1;
    for (const section of order) {
      const at = md.indexOf(section);
      expect(at, `missing section: ${section}`).toBeGreaterThan(-1);
      expect(at, `out of order: ${section}`).toBeGreaterThan(last);
      last = at;
    }
  });

  it('renders empty Included Changes subsections as "n/a" rather than dropping them', () => {
    const md = renderPrMarkdown(draft()); // no fixes, no improvements
    expect(md).toContain('### Fixes\n\n- n/a');
    expect(md).toContain('### Improvements\n\n- n/a');
  });

  it('renders Azure HTML checkboxes as real <input> elements (not literal [ ]/[x])', () => {
    const html = renderPrHtml(draft({ typeOfChange: { documentation: true } }));
    // checked box for the selected type, unchecked for the others — never literal brackets
    expect(html).toContain('<input type="checkbox" checked /> Documentation');
    expect(html).toContain('<input type="checkbox" /> Feature');
    expect(html).not.toContain('[ ] Feature');
    expect(html).not.toContain('[x] Documentation');
  });

  it('checks Type of Change and Testing boxes that are set, leaves the rest blank', () => {
    const md = renderPrMarkdown(
      draft({ typeOfChange: { feature: true, fix: true }, testing: { unit: true, manual: true } }),
    );
    expect(md).toContain('- [x] Feature');
    expect(md).toContain('- [x] Fix');
    expect(md).toContain('- [ ] Improvement');
    expect(md).toContain('- [ ] Refactor');
    expect(md).toContain('- [x] Unit tests');
    expect(md).toContain('- [ ] Integration tests');
    expect(md).toContain('- [x] Manual testing');
  });

  it('always renders the Checklist blank for the human to tick after creation', () => {
    const md = renderPrMarkdown(draft());
    expect(md).toContain('- [ ] Self-review completed');
    expect(md).toContain('- [ ] Created on a dedicated branch (not the default branch)');
    expect(md).toContain('- [ ] CI passing');
    expect(md).toContain('- [ ] Ready to merge');
    // never pre-checked
    expect(md).not.toContain('- [x] Self-review completed');
  });

  it('omits Notes when absent and renders it when present', () => {
    expect(renderPrMarkdown(draft())).not.toContain('## Notes');
    const md = renderPrMarkdown(draft({ notes: 'Deploy after the migration.' }));
    expect(md).toContain('## Notes');
    expect(md).toContain('Deploy after the migration.');
    // Notes sits between Testing and Checklist
    expect(md.indexOf('## Notes')).toBeGreaterThan(md.indexOf('## Testing'));
    expect(md.indexOf('## Notes')).toBeLessThan(md.indexOf('## Checklist'));
  });

  it('renders HTML for azure', () => {
    expect(renderPrHtml(draft())).toContain('<h2>Summary</h2>');
  });

  it('neutralizes accidental "#<number>" so no provider autolinks it', () => {
    const md = renderPrMarkdown(
      draft({ summary: 'Closes the gap from #1010 and note #42.', features: ['bump to v#7'] }),
    );
    // the raw "#<digit>" adjacency is broken (zero-width space inserted) ...
    expect(md).not.toContain('#1010');
    expect(md).not.toContain('#42');
    expect(md).not.toContain('#7');
    // ... but the visible glyphs are preserved
    expect(md).toContain('#\u200B1010');
    expect(md).toContain('v#\u200B7');
  });

  it('keeps "#<number>" intact in Related issues (intentional references)', () => {
    const md = renderPrMarkdown(draft({ relatedIssues: ['#1010', 'AUTH-9'] }));
    expect(md).toContain('- #1010');
    expect(md).not.toContain('#\u200B1010');
  });

  it('accepts a body at the limit and rejects one over it', () => {
    expect(() => assertWithinBodyLimit('x'.repeat(MAX_PR_BODY))).not.toThrow();
    expect(() => assertWithinBodyLimit('x'.repeat(MAX_PR_BODY + 1))).toThrow(
      /is \d+ chars; the limit is 4000/,
    );
  });
});

describe('pr command construction', () => {
  it('builds an azure create command', () => {
    const args = azureCreateArgs(draft(), '<p>x</p>', 'feat/x', 'main', 'Repo');
    expect(args.slice(0, 5)).toEqual(['az', 'repos', 'pr', 'create', '--title']);
    expect(args).toContain('--source-branch');
    expect(args).toContain('--target-branch');
    expect(args).toContain('--repository');
  });

  it('extracts azure work-item ids from related issues (bare, #, AB#), ignoring non-numeric', () => {
    expect(azureWorkItemIds(['123', '#456', 'AB#789', 'N/A', 'AUTH-9', 'ab#123'])).toEqual([
      '123',
      '456',
      '789',
    ]);
    // dedupes and preserves first-seen order
    expect(azureWorkItemIds(['#5', '5', 'AB#5'])).toEqual(['5']);
    // the default "N/A"-only draft links nothing
    expect(azureWorkItemIds(['N/A'])).toEqual([]);
  });

  it('links referenced work items to an azure PR via --work-items (space-separated)', () => {
    const args = azureCreateArgs(
      draft({ relatedIssues: ['1219', '#42'] }),
      '<p>x</p>',
      'feat/x',
      'main',
      'Repo',
    );
    const at = args.indexOf('--work-items');
    expect(at).toBeGreaterThan(-1);
    expect(args[at + 1]).toBe('1219');
    expect(args[at + 2]).toBe('42');
  });

  it('omits --work-items when no related issue is a work-item reference', () => {
    const args = azureCreateArgs(draft(), '<p>x</p>', 'feat/x', 'main', 'Repo'); // relatedIssues: ['N/A']
    expect(args).not.toContain('--work-items');
  });

  it('builds an azure update command (identified by --id, no --repository)', () => {
    const args = azureUpdateArgs('42', draft(), '<p>x</p>');
    expect(args.slice(0, 5)).toEqual(['az', 'repos', 'pr', 'update', '--id']);
    expect(args).toContain('42');
    expect(args).toContain('--title');
    expect(args).toContain('--description');
    expect(args).not.toContain('--repository');
  });

  it('pr update cannot link work items, so an edit links them through work-item add', () => {
    expect(azureUpdateArgs('42', draft({ relatedIssues: ['1219'] }), '<p>x</p>')).not.toContain(
      '--work-items',
    );
    expect(azureWorkItemListArgs('42')).toEqual([
      'az',
      'repos',
      'pr',
      'work-item',
      'list',
      '--id',
      '42',
      '--output',
      'json',
    ]);
    const args = azureWorkItemAddArgs('42', draft({ relatedIssues: ['1219', 'AB#1220'] }), []);
    expect(args).toEqual([
      'az',
      'repos',
      'pr',
      'work-item',
      'add',
      '--id',
      '42',
      '--work-items',
      '1219',
      '1220',
    ]);
  });

  it('an edit links only the work items the PR does not link yet', () => {
    const linked = parseLinkedWorkItems('[{"id": 1219, "fields": {}}, {"nope": 1}]');
    expect(linked).toEqual(['1219']);
    const edited = draft({ relatedIssues: ['1219', '#1780'] });
    expect(azureWorkItemAddArgs('42', edited, linked)?.slice(-2)).toEqual(['--work-items', '1780']);
    expect(azureWorkItemAddArgs('42', draft({ relatedIssues: ['1219'] }), linked)).toBeUndefined();
    expect(azureWorkItemAddArgs('42', draft(), [])).toBeUndefined(); // N/A links nothing
    expect(parseLinkedWorkItems('')).toEqual([]);
  });

  it('keeps the azure PR description inline off Windows (unchanged behaviour)', () => {
    const html = renderPrHtml(draft());
    expect(html).toContain('\n'); // precondition: the body really is multi-line
    const inline = azFileArg(html, 'kodi-test-', 'linux');
    expect(inline).toBe(html);
    for (const args of [
      azureCreateArgs(draft(), inline, 'feat/x', 'main', 'Repo'),
      azureUpdateArgs('42', draft(), inline),
    ]) {
      expect(args[args.indexOf('--description') + 1]).toBe(html);
    }
  });

  it('routes the multi-line azure PR description through an @file ref on Windows', () => {
    // Inline, az's `.cmd` shim truncates the body at its first newline and drops
    // every flag after it (`--work-items`, `--repository`).
    const descriptionArg = azFileArg(renderPrHtml(draft()), 'kodi-test-', 'win32');

    for (const args of [
      azureCreateArgs(draft(), descriptionArg, 'feat/x', 'main', 'Repo'),
      azureUpdateArgs('42', draft(), descriptionArg),
    ]) {
      // The description is passed as an @<path> token, never inline HTML.
      const desc = args[args.indexOf('--description') + 1];
      expect(desc).toBe(descriptionArg);
      expect(desc.startsWith('@')).toBe(true);
      // No argv value carries a newline — the invariant that keeps the shim from
      // dropping the body and every flag after it.
      for (const a of args) expect(a).not.toContain('\n');
    }
  });

  it('omits --draft by default and adds it when requested', () => {
    expect(azureCreateArgs(draft(), '<p>x</p>', 'feat/x', 'main')).not.toContain('--draft');
    // az takes an explicit boolean value after --draft
    const az = azureCreateArgs(draft(), '<p>x</p>', 'feat/x', 'main', undefined, true);
    expect(az).toContain('--draft');
    expect(az[az.indexOf('--draft') + 1]).toBe('true');
  });
});

describe('--testing e2e', () => {
  it('accepts e2e as its own box rather than filing an E2E suite under integration', () => {
    const md = renderPrMarkdown(draft({ testing: { e2e: true } }));
    expect(md).toContain('- [x] End-to-end tests');
    expect(md).toContain('- [ ] Integration tests');
  });

  it('still requires at least one testing box', () => {
    const r = PrSchema.safeParse({
      title: 'A valid title',
      summary: 'x',
      typeOfChange: { fix: true },
      relatedIssues: ['N/A'],
      testing: {},
    });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => /e2e/.test(i.message))).toBe(true);
  });
});

describe('assertSourcePublished', () => {
  it('passes when the branch is on the remote', () => {
    expect(() =>
      assertSourcePublished('slice/task-0002', '/repo', () => 'sha\trefs/heads/slice/task-0002\n'),
    ).not.toThrow();
  });

  it('names the push command instead of letting az report an unknown ref', () => {
    const empty = () => '';
    expect(() => assertSourcePublished('slice/task-0002', '/repo', empty)).toThrow(
      /does not exist on origin/,
    );
    expect(() => assertSourcePublished('slice/task-0002', '/repo', empty)).toThrow(
      /git push -u origin slice\/task-0002/,
    );
  });

  it('never blocks when the remote cannot be interrogated', () => {
    expect(() =>
      assertSourcePublished('slice/task-0002', '/repo', () => {
        throw new Error('offline');
      }),
    ).not.toThrow();
  });
});

describe('pr list', () => {
  it('asks azure for json, with the repository only when one is configured', () => {
    expect(azureListArgs('Repo')).toEqual([
      'az',
      'repos',
      'pr',
      'list',
      '--output',
      'json',
      '--repository',
      'Repo',
    ]);
    expect(azureListArgs()).not.toContain('--repository');
  });

  it('normalizes an azure listing, shortening its fully-qualified refs', () => {
    const rows = parseAzurePrList(
      JSON.stringify([
        {
          pullRequestId: 42,
          title: 'fix: thing',
          sourceRefName: 'refs/heads/slice/task-0004',
          targetRefName: 'refs/heads/develop',
          status: 'active',
          creationDate: '2026-09-16T09:04:39Z',
        },
      ]),
    );
    expect(rows[0].source).toBe('slice/task-0004');
    expect(rows[0].target).toBe('develop');
    expect(rows[0].id).toBe('42');
  });

  it('names who opened an azure PR, and stays silent when azure does not say', () => {
    const rows = parseAzurePrList(
      JSON.stringify([
        { pullRequestId: 1, createdBy: { displayName: 'Ana' } },
        { pullRequestId: 2 },
      ]),
    );
    expect(rows.map((r) => r.author)).toEqual(['Ana', undefined]);
  });

  it('renders the target branch on every row', () => {
    const out = renderPrList([
      {
        id: '8',
        title: 'feat: slice 3',
        source: 'slice/task-0003',
        target: 'develop',
        state: 'OPEN',
      },
      { id: '10', title: 'fix: y', source: 'slice/task-0004', target: 'main', state: 'OPEN' },
    ]);
    expect(out).toContain('slice/task-0003 → develop');
    expect(out).toContain('slice/task-0004 → main');
    // aligned columns: both rows start their branch cell at the same offset
    const [a, b] = out.split('\n');
    expect(a.indexOf('slice/task-0003')).toBe(b.indexOf('slice/task-0004'));
  });

  it('says so rather than printing nothing on an empty board', () => {
    expect(renderPrList([])).toBe('No open pull requests.');
    expect(parseAzurePrList('')).toEqual([]);
  });
});

describe('assertAzure', () => {
  it('passes for azure and refuses anything else, naming what it got', () => {
    expect(() => assertAzure('azure')).not.toThrow();
    expect(() => assertAzure('local')).toThrow(/need the azure provider, not "local"/);
    expect(() => assertAzure('github')).toThrow(/need the azure provider, not "github"/);
  });
});

describe('pr create hands off its tickets', () => {
  it('takes the ticket from a slice branch', () => {
    expect(ticketsForPr('slice/task-0012', [], false)).toEqual(['TASK-0012']);
  });

  it('prefers --ticket, in its written form', () => {
    expect(ticketsForPr('proposal-links', ['task-1', 'TASK-0007'], false)).toEqual([
      'TASK-0001',
      'TASK-0007',
    ]);
  });

  it('refuses a PR that names no ticket', () => {
    expect(() => ticketsForPr('proposal-links', [], false)).toThrow(/--ticket <key>/);
  });

  it('hands off nothing only when told so, and not both ways at once', () => {
    expect(ticketsForPr('release', [], true)).toEqual([]);
    expect(() => ticketsForPr('release', ['1'], true)).toThrow(/contradict/);
  });

  it('reads the PR id az printed', () => {
    expect(prRefFrom('{"pullRequestId": 42, "title": "x"}')).toBe('42');
    expect(prRefFrom('not json')).toBeUndefined();
  });

  it('refuses to hand off a ticket with a sub task still open', async () => {
    const ticket = (statuses: unknown[]) => ({
      get: async (key: string) =>
        ({ key, subTasks: statuses.map((status, i) => ({ id: `ST-0${i + 1}`, status })) }) as never,
    });
    await expect(
      assertReadyForReview(ticket(['done', { promotedTo: 'TASK-0002' }]), ['TASK-0001']),
    ).resolves.toBeUndefined();
    await expect(
      assertReadyForReview(ticket(['done', 'in progress']), ['TASK-0001']),
    ).rejects.toThrow(/TASK-0001 cannot be handed off: ST-02 \(in progress\)/);
    await expect(assertReadyForReview({ get: async () => null }, ['TASK-0009'])).rejects.toThrow(
      /TASK-0009 not found/,
    );
  });

  it('records the PR on every ticket, and moves only the handed-off ones', async () => {
    const calls: string[] = [];
    const provider = {
      linkPr: async (key: string, pr: string) => {
        calls.push(`link ${key} ${pr}`);
        return {} as never;
      },
      setStatus: async (key: string, status: string) => {
        calls.push(`status ${key} ${status}`);
        return { key, status } as never;
      },
    };
    const lines = await handOffTickets(provider, '42', ['1'], ['2']);
    expect(calls).toEqual(['link 1 42', 'status 1 To review', 'link 2 42']);
    expect(lines).toEqual(['1 → To review (PR 42)', '2 ↔ 42']);
  });
});
