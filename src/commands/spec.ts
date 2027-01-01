import { relative } from 'node:path';
import { Command } from 'commander';
import { gitIdentity } from '../approval.js';
import { findProjectRoot } from '../config.js';
import { execRead } from '../exec.js';
import {
  DOCUMENT_KINDS,
  idOf,
  listOf,
  loadIndex,
  mustGet,
  nameOf,
  statusOf,
  typeOf,
  type DocumentKind,
  type SpecArtifact,
  type SpecIndex,
} from '../spec/artifacts.js';
import { syncDerivedTable } from '../spec/chain.js';
import { ticketContext } from '../spec/context.js';
import {
  amend,
  cancelAmend,
  cancelSupersede,
  changeLinks,
  createDocument,
  deprecate,
  readiness,
  Refused,
  renderFindings,
  setStatus,
  supersede,
} from '../spec/lifecycle.js';
import { fixArtifact, lintArtifact, type Finding } from '../spec/lint.js';
import { reachOf } from '../spec/links.js';
import { hldRoot, nextId } from '../spec/store.js';

function out(data: unknown, json: boolean, human: () => string) {
  if (json) process.stdout.write(JSON.stringify(data) + '\n');
  else process.stdout.write(human() + '\n');
}

function collect(value: string, previous: string[]): string[] {
  return previous.concat([value]);
}

/** `Full Name <email>` from the git identity of the repository at `cwd`. */
export function gitAuthor(cwd: string, read: (args: string[]) => string = execRead): string {
  const { name, email } = gitIdentity(cwd, read);
  if (!name || !email) {
    throw new Error(
      'the author of an artifact comes from git: set user.name and user.email ' +
        '(git config user.name "Full Name"; git config user.email you@example.com)',
    );
  }
  return `${name} <${email}>`;
}

function documentKind(value: string): DocumentKind {
  const kind = value.toLowerCase();
  if (!(DOCUMENT_KINDS as readonly string[]).includes(kind)) {
    throw new Error(
      kind === 'ticket' || kind === 'task'
        ? 'a ticket is created with kodi tickets create -f <draft>.json --hld <HLD-ID>'
        : `"${value}" is not a kind of document: use one of ${DOCUMENT_KINDS.join(', ')}`,
    );
  }
  return kind as DocumentKind;
}

/** What one artifact shows in a listing, read from its front matter. */
function summary(a: SpecArtifact, projectRoot: string) {
  return {
    id: a.id,
    kind: a.kind,
    type: typeOf(a),
    status: statusOf(a),
    open_questions:
      typeof a.frontMatter.open_questions === 'number' ? a.frontMatter.open_questions : null,
    name: nameOf(a),
    path: relative(projectRoot, a.path),
  };
}

/** Run a command body; a refusal prints its reason and exits 1 instead of a stack. */
async function guarded(run: () => void | Promise<void>): Promise<void> {
  try {
    await run();
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    process.stderr.write(`${e.message}\n`);
    process.exitCode = 1;
  }
}

/**
 * `kodi spec` — the documents of a planning: HLD, PRD, FDD and ADR. The CLI creates
 * each file, owns its front matter, checks it against its type and moves it through
 * its statuses; an agent only fills the body.
 */
export function registerSpecCommand(program: Command) {
  const spec = program
    .command('spec')
    .description('Create, check and move the planning documents: HLD, PRD, FDD and ADR');

  const context = () => {
    const projectRoot = findProjectRoot(process.cwd());
    return { projectRoot, index: loadIndex(hldRoot(projectRoot)) };
  };

  spec
    .command('new <kind>')
    .description('Create an HLD, PRD, FDD or ADR from the template of its type, in draft')
    .requiredOption('--type <type>', 'the type of the document; it cannot change afterwards')
    .requiredOption('--name <name>', 'the human-readable name')
    .option('--slug <slug>', 'kebab-case slug of the file name (default: from the name)')
    .option('--from <id>', 'an artifact this one derives from (repeatable)', collect, [])
    .option('--adr <id>', 'an ADR that binds this PRD or FDD (repeatable)', collect, [])
    .option('--link-back', 'ADR: add it to related_adrs of each PRD or FDD in --from', false)
    .option('--json', 'machine-readable output', false)
    .action((kindArg: string, o) =>
      guarded(() => {
        const kind = documentKind(kindArg);
        const { projectRoot, index } = context();
        const created = createDocument(index, {
          kind,
          type: String(o.type),
          name: String(o.name),
          slug: o.slug,
          from: o.from,
          adrs: o.adr,
          linkBack: o.linkBack,
          author: gitAuthor(projectRoot),
        });
        const s = summary(created, projectRoot);
        out(s, o.json, () => `Created ${s.id} (${s.type}, ${s.status})\n${s.path}`);
      }),
    );

  spec
    .command('next-id <kind>')
    .description('The ID the next document of a kind would get; creates nothing')
    .option('--json', 'machine-readable output', false)
    .action((kindArg: string, o) => {
      const id = nextId(context().index.root, documentKind(kindArg));
      out({ nextId: id }, o.json, () => id);
    });

  spec
    .command('list [kind]')
    .description('List the documents: ID, type, status, open questions, name')
    .option('--status <status>', 'only the documents in this status')
    .option('--json', 'machine-readable output', false)
    .action((kindArg: string | undefined, o) => {
      const { projectRoot, index } = context();
      const kind = kindArg ? documentKind(kindArg) : undefined;
      const rows = index.all
        .filter((a) => a.kind !== 'ticket' && (!kind || a.kind === kind))
        .filter((a) => !o.status || statusOf(a) === o.status)
        .map((a) => summary(a, projectRoot));
      out(rows, o.json, () =>
        rows.length
          ? rows
              .map(
                (r) =>
                  `${r.id}  ${r.type.padEnd(11)}  ${r.status.padEnd(10)}  ` +
                  `open questions: ${r.open_questions ?? '?'}  ${r.name}`,
              )
              .join('\n')
          : 'No documents.',
      );
    });

  spec
    .command('get <id>')
    .description(
      'The path and the front matter of one artifact, and what approving or deprecating it ' +
        'would replace, correct and take along',
    )
    .option('--json', 'machine-readable output', false)
    .action((id: string, o) =>
      guarded(() => {
        const { projectRoot, index } = context();
        const a = mustGetOrRefuse(index, id);
        const reach = reachOf(index, a);
        const ids = (docs: SpecArtifact[]) => docs.map((d) => d.id);
        const data = {
          path: relative(projectRoot, a.path),
          frontMatter: a.frontMatter,
          ...(reach.replaces.length ? { replaces: ids(reach.replaces) } : {}),
          ...(reach.corrects.length ? { corrects: reach.corrects[0].id } : {}),
          ...(reach.takesAlong.length ? { takesAlong: ids(reach.takesAlong) } : {}),
        };
        out(data, o.json, () =>
          [
            data.path,
            ...Object.entries(a.frontMatter).map(
              ([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') || '[]' : (v ?? '')}`,
            ),
            ...(data.replaces ? [`replaces: ${data.replaces.join(', ')}`] : []),
            ...(data.corrects ? [`corrects: ${data.corrects}`] : []),
            ...(data.takesAlong ? [`takes along: ${data.takesAlong.join(', ')}`] : []),
          ].join('\n'),
        );
      }),
    );

  spec
    .command('lint [id]')
    .description('Check one artifact, or every one, against its type and the rules of its status')
    .option(
      '--fix',
      'also rewrite what the CLI owns: open_questions, the Derived Artifacts of an HLD',
    )
    .option('--json', 'machine-readable output', false)
    .action((id: string | undefined, o) =>
      guarded(() => {
        let { index } = context();
        const ids = id ? [mustGetOrRefuse(index, id).id] : index.all.map((a) => a.id);
        const fixed: Array<{ id: string; fixed: string[] }> = [];
        if (o.fix) {
          for (const one of ids) {
            const changes = fixArtifact(index, mustGet(index, one));
            if (changes.length) fixed.push({ id: one, fixed: changes });
          }
          index = loadIndex(index.root);
        }
        const findings: Finding[] = ids.flatMap((one) => lintArtifact(index, mustGet(index, one)));
        const errors = findings.filter((f) => f.severity === 'error').length;
        if (errors) process.exitCode = 1;
        out({ findings, fixed }, o.json, () => {
          const lines = fixed.map((f) => `${f.id}: rewrote ${f.fixed.join(', ')}`);
          for (const one of ids) {
            const mine = findings.filter((f) => f.id === one);
            if (mine.length) lines.push(`${one}`, renderFindings(mine));
          }
          const warnings = findings.length - errors;
          lines.push(
            findings.length
              ? `${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}`
              : `${ids.length} artifact${ids.length === 1 ? '' : 's'} clean`,
          );
          return lines.join('\n');
        });
      }),
    );

  spec
    .command('set-status <id> <status>')
    .description(
      'Move a document: draft, review, approved (an HLD: draft, approved). Approving and ' +
        "reopening need the human's answer to the approval question; approving one " +
        'supersedes what it replaces and amends what it corrects',
    )
    .option('--json', 'machine-readable output', false)
    .action((id: string, status: string, o) =>
      guarded(() => {
        const { index } = context();
        const a = setStatus(index, mustGetOrRefuse(index, id), status);
        const approved = statusOf(a) === 'approved';
        const superseded = approved ? listOf(a, 'supersedes') : [];
        const amends = approved ? idOf(a, 'amends') : undefined;
        const data = {
          id: a.id,
          status: statusOf(a),
          superseded,
          amended: amends ? [amends] : [],
        };
        out(data, o.json, () =>
          [
            `${a.id} → ${statusOf(a)}`,
            ...superseded.map((d) => `${d} → superseded, replaced by ${a.id}`),
            ...data.amended.map((d) => `${d} → amended, corrected by ${a.id}`),
          ].join('\n'),
        );
      }),
    );

  spec
    .command('link <id>')
    .description('Add an artifact to derived_from (--from) or an ADR to related_adrs (--adr)')
    .option('--from <id>', 'an artifact this one derives from (repeatable)', collect, [])
    .option('--adr <id>', 'an ADR that binds it (repeatable)', collect, [])
    .option('--remove', 'take the IDs out instead', false)
    .option('--json', 'machine-readable output', false)
    .action((id: string, o) =>
      guarded(() => {
        if (!o.from.length && !o.adr.length) throw new Refused('link needs --from or --adr');
        const { index } = context();
        const a = changeLinks(index, mustGetOrRefuse(index, id), {
          from: o.from,
          adrs: o.adr,
          remove: o.remove,
        });
        const data = {
          id: a.id,
          derived_from: listOf(a, 'derived_from'),
          related_adrs: listOf(a, 'related_adrs'),
        };
        out(data, o.json, () =>
          [
            a.id,
            `derived_from: ${data.derived_from.join(', ') || '[]'}`,
            ...('related_adrs' in a.frontMatter
              ? [`related_adrs: ${data.related_adrs.join(', ') || '[]'}`]
              : []),
          ].join('\n'),
        );
      }),
    );

  spec
    .command('supersede <id>')
    .description(
      'Name the PRD, FDD or ADR that replaces one in force; the old one becomes ' +
        'superseded when the new one is approved',
    )
    .option('--by <id>', 'the draft or review artifact of the same kind that replaces it')
    .option('--cancel', 'withdraw the replacement named, while it is not approved', false)
    .option('--json', 'machine-readable output', false)
    .action((id: string, o) =>
      guarded(() => {
        const { index } = context();
        if (o.cancel) {
          if (o.by) throw new Refused('supersede takes --by or --cancel, not both');
          const old = cancelSupersede(index, mustGetOrRefuse(index, id));
          out(
            { id: old.id, status: statusOf(old), superseded_by: null },
            o.json,
            () => `${old.id}: replacement withdrawn, still ${statusOf(old)}`,
          );
          return;
        }
        if (!o.by) throw new Refused('supersede needs --by <ID of the replacement>, or --cancel');
        const by = mustGetOrRefuse(index, o.by);
        const old = supersede(index, mustGetOrRefuse(index, id), by);
        out(
          { id: old.id, status: statusOf(old), superseded_by: by.id },
          o.json,
          () =>
            `${old.id} will be superseded by ${by.id}: it stays ${statusOf(old)} until ` +
            `${by.id} is approved`,
        );
      }),
    );

  spec
    .command('amend <id>')
    .description(
      'Name the PRD, FDD or ADR that corrects one in force; both stay in force, and the ' +
        'corrected one becomes amended when the correction is approved. Not kodi tickets ' +
        'amend, which edits the content of a ticket',
    )
    .option('--by <id>', 'the draft or review artifact of the same kind that corrects it')
    .option('--cancel', 'withdraw the correction named in --by, while it is not approved', false)
    .option('--json', 'machine-readable output', false)
    .action((id: string, o) =>
      guarded(() => {
        if (!o.by) throw new Refused('amend needs --by <ID of the correction>');
        const { index } = context();
        const corrected = mustGetOrRefuse(index, id);
        const by = mustGetOrRefuse(index, o.by);
        if (o.cancel) cancelAmend(index, corrected, by);
        else amend(index, corrected, by);
        const status = statusOf(corrected);
        out(
          { id: corrected.id, status, amended_by: listOf(corrected, 'amended_by') },
          o.json,
          () =>
            o.cancel
              ? `${corrected.id}: correction ${by.id} withdrawn, still ${status}`
              : `${corrected.id} will be corrected by ${by.id}: it stays ${status} until ` +
                `${by.id} is approved`,
        );
      }),
    );

  spec
    .command('deprecate <id>')
    .description(
      'Deprecate a PRD, FDD or ADR in force that stopped being true, with no replacement, or ' +
        "record why one already deprecated was. Needs the human's answer to the approval question",
    )
    .option('--reason <text>', 'why, in one line: the same text as in the approval question')
    .option('--json', 'machine-readable output', false)
    .action((id: string, o) =>
      guarded(() => {
        const { index } = context();
        const done = deprecate(index, mustGetOrRefuse(index, id), String(o.reason ?? ''));
        const a = done.document;
        const data = {
          id: a.id,
          status: statusOf(a),
          deprecated_reason: idOf(a, 'deprecated_reason'),
          deprecated: done.along.map((x) => x.id),
          still_in_force: done.stillInForce.map((x) => x.id),
        };
        out(data, o.json, () =>
          [
            `${a.id} → deprecated`,
            ...data.deprecated.map((x) => `${x} → deprecated, with ${a.id}`),
            ...(done.corrected
              ? [
                  `${done.corrected.id} → ${statusOf(done.corrected)}, no longer corrected ` +
                    `by ${a.id}`,
                ]
              : []),
            ...(done.stillInForce.length
              ? [
                  'Still in force, and derived from what was deprecated; decide about each one:',
                  ...done.stillInForce.map((x) => `${x.id}  ${statusOf(x)}  ${nameOf(x)}`),
                ]
              : []),
          ].join('\n'),
        );
      }),
    );

  spec
    .command('index <id>')
    .description(
      'Rewrite the Derived Artifacts table of an HLD from the artifacts that derive from it',
    )
    .option('--json', 'machine-readable output', false)
    .action((id: string, o) =>
      guarded(() => {
        const { index } = context();
        const hld = mustGetOrRefuse(index, id);
        if (hld.kind !== 'hld') throw new Refused(`${hld.id} is not an HLD`);
        const changed = syncDerivedTable(index, hld);
        out({ id: hld.id, changed }, o.json, () =>
          changed
            ? `${hld.id}: Derived Artifacts rewritten`
            : `${hld.id}: Derived Artifacts is current`,
        );
      }),
    );

  spec
    .command('ready <id>')
    .description(
      'Whether tickets can be created from an HLD: it and everything derived from it ' +
        'in force, with no open question; what was replaced or deprecated is left out',
    )
    .option('--json', 'machine-readable output', false)
    .action((id: string, o) =>
      guarded(() => {
        const { projectRoot, index } = context();
        const result = readiness(index, mustGetOrRefuse(index, id));
        if (!result.ready) process.exitCode = 1;
        const artifacts = result.artifacts.map((a) => ({
          ...a,
          path: relative(projectRoot, a.path),
        }));
        out({ id: artifacts[0].id, ready: result.ready, artifacts }, o.json, () =>
          [
            ...artifacts.map(
              (a) =>
                `${a.id}  ${a.type.padEnd(11)}  ${a.status.padEnd(10)}  ` +
                `open questions: ${a.open_questions}` +
                (a.blocking.length ? `  ✗ ${a.blocking.join('; ')}` : '') +
                (a.left_out ? `  left out: ${a.left_out}` : ''),
            ),
            result.ready
              ? `${artifacts[0].id} is ready for tickets.`
              : `${artifacts[0].id} is not ready for tickets.`,
          ].join('\n'),
        );
      }),
    );

  spec
    .command('context <ticket>')
    .description('The whole ticket and, from the artifacts it points to, only what it cites')
    .action((ref: string) =>
      guarded(() => {
        const { index } = context();
        process.stdout.write(ticketContext(index, mustGetOrRefuse(index, ref)));
      }),
    );

  return spec;
}

/** {@link mustGet}, as a refusal: a wrong ID is the caller's mistake, not a crash. */
function mustGetOrRefuse(index: SpecIndex, ref: string): SpecArtifact {
  try {
    return mustGet(index, ref);
  } catch (e) {
    throw new Refused(e instanceof Error ? e.message : String(e));
  }
}
