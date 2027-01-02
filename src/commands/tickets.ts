import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { Command } from 'commander';
import {
  approverFields,
  checkApproval,
  consumeApproval,
  type ApproverFields,
} from '../approval.js';
import {
  DEFAULT_WORKTREES_DIR,
  findProjectRoot,
  loadBoardConfig,
  worktreeSettings,
} from '../config.js';
import {
  checkoutLayout,
  DEFAULT_REMOTE,
  mainCheckout,
  pieceWorktreeAt,
  samePath,
  sliceBranchName,
  startSliceGit,
  worktreeGitDir,
} from '../git.js';
import { SubTasksNotLinked } from '../providers/base.js';
import { resolveProvider } from '../providers/index.js';
import { subTaskReadiness, type SubTaskReadiness } from '../providers/sub-tasks.js';
import type { SubTaskState, TicketProvider, TicketRef, TicketView } from '../providers/types.js';
import { Refused } from '../spec/lifecycle.js';
import { parseId } from '../spec/store.js';
import {
  addPiece,
  listPieces,
  mergePiece,
  openRepo,
  removeWork,
  type PieceListing,
} from '../sub-task-worktrees.js';
import {
  SUB_TASK_STATUSES,
  TICKET_STATUSES,
  type SubTaskStatus,
  type TicketStatus,
} from '../templates/ticket.js';
import { deleteTaskMemory, ticketsWithMemory } from '../task-memory.js';
import { prepareWorktree } from '../worktree-preparation.js';
import { gitAuthor } from './spec.js';

function out(data: unknown, json: boolean, human: () => string) {
  if (json) process.stdout.write(JSON.stringify(data) + '\n');
  else process.stdout.write(human() + '\n');
}

/** Run a command body; a refusal prints its reason and exits 1 instead of a stack. */
async function guarded(run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    process.stderr.write(`${e.message}\n`);
    process.exitCode = 1;
  }
}

/** A JSON draft read from disk, as `create -f` and `amend -f` take it. */
function readDraft(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf-8'));
  } catch (e) {
    throw new Refused(`cannot read the draft ${path}: ${e instanceof Error ? e.message : e}`);
  }
}

const subTaskLabel = (state: SubTaskState) =>
  typeof state === 'string' ? state : `promoted to ${state.promotedTo}`;

/** The ready sub tasks for a human, then what each of the others waits on. */
function renderReadiness({ ready, waiting }: SubTaskReadiness): string {
  const waitingOn = (s: SubTaskReadiness['waiting'][number]) =>
    s.waitingOn.map((d) => `${d.id} (${String(d.status)})`).join(', ');
  return [
    ...(ready.length ? ready.map((s) => `${s.id}  ${s.subTask}`) : ['(none)']),
    'waiting:',
    ...(waiting.length
      ? waiting.map((s) => `${s.id}  ${s.subTask}  ← ${waitingOn(s)}`)
      : ['(none)']),
  ].join('\n');
}

/**
 * Write a ticket, then schedule it when an iteration is given. A ticket whose sub tasks
 * could not all be linked was written all the same, so it is scheduled before refusing. A
 * refusal after the write always says that the ticket was written; a preview never does.
 */
export async function writeAndSchedule(
  provider: TicketProvider,
  write: () => Promise<TicketView>,
  iteration?: string,
): Promise<TicketView> {
  const result = await write().catch((e: unknown) => {
    if (e instanceof SubTasksNotLinked) return e;
    throw e;
  });
  const unlinked = result instanceof SubTasksNotLinked ? result : undefined;
  let scheduled: TicketView | undefined;
  if (iteration) {
    try {
      scheduled = await provider.setIteration(result.key, iteration);
    } catch (e) {
      throw new Refused(
        [
          ...(unlinked ? [unlinked.message] : []),
          (provider.dryRun ? `(dry-run) ${result.key}` : `${result.key} was written, but it`) +
            ` could not be scheduled in "${iteration}": ` +
            (e instanceof Error ? e.message : String(e)),
        ].join('\n'),
      );
    }
  }
  if (result instanceof SubTasksNotLinked) throw result;
  return scheduled ?? result;
}

/** One ticket for a human: where it is, where it stands, and its sub tasks. */
function renderTicket(t: TicketView, projectRoot: string): string {
  return [
    `${t.key}  (${t.status})  ${t.name}`,
    relative(projectRoot, t.path),
    ...(t.hld ? [`hld: ${t.hld}`] : []),
    ...(t.workItem ? [`work item: ${t.workItem}`] : []),
    ...(t.iteration ? [`iteration: ${t.iteration}`] : []),
    ...(t.pr ? [`pr: ${t.pr}`] : []),
    `depends on: ${t.dependsOn.join(', ') || '(none)'}`,
    ...(t.subTasks.length
      ? [
          'sub tasks:',
          ...t.subTasks.map((s) => `  ${s.id}  ${subTaskLabel(s.status).padEnd(12)}  ${s.subTask}`),
        ]
      : ['sub tasks: (none)']),
  ].join('\n');
}

/** Every command that can write takes `--yes`; `deps` only reads without `--add`. */
function writesTicket(command: Command): boolean {
  if (!command.options.some((o) => o.long === '--yes')) return false;
  return command.name() !== 'deps' || command.opts().add.length > 0;
}

/** Refuse a write from the worktree of a sub task, whose ticket file is only a copy. */
function assertNotInPieceWorktree(): void {
  const piece = pieceWorktreeAt(process.cwd());
  if (!piece) return;
  throw new Refused(
    'this is a sub task worktree: only the session writes the ticket, ' +
      `in the checkout of ${sliceBranchName(piece.key)}`,
  );
}

/** Prepare the worktree of the ticket itself, by the rules of a sub task's. */
function prepareTicketWorktree(
  key: string,
  root: string,
  worktreePath: string,
  settings: ReturnType<typeof worktreeSettings>,
  dryRun: boolean,
): void {
  const layout = checkoutLayout(root);
  const gitDir = worktreeGitDir(layout.commonDir, worktreePath);
  if (!gitDir && existsSync(worktreePath)) {
    throw new Refused(`${worktreePath} exists and is not the worktree of ${key}: move it away`);
  }
  prepareWorktree({
    label: key,
    root: join(worktreePath, layout.prefix),
    mainRoot: join(mainCheckout(layout) ?? layout.top, layout.prefix),
    gitDir,
    settings,
    dryRun,
  });
}

/**
 * Move the copy of a local ticket that its new worktree holds: the build reads and writes
 * the status there from now on. A copy that cannot move is named, and stops nothing.
 */
async function startCopy(root: string, worktreePath: string, key: string): Promise<void> {
  const at = join(worktreePath, checkoutLayout(root).prefix);
  if (samePath(at, root)) return;
  try {
    await resolveProvider(at, { yes: true }).start(key);
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    process.stderr.write(`warning: ${key} was not moved in ${at}: ${reason}\n`);
  }
}

const memoryGone = (key: string) => `deleted the memory of ${key}`;

/**
 * Delete the memory of a ticket; returns whether there was one. A memory that cannot be
 * deleted is named, and undoes nothing: the next start tries again.
 */
function forgetTicket(root: string, key: string): boolean {
  try {
    return deleteTaskMemory(root, key);
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
    return false;
  }
}

/**
 * Delete the memory of every ticket known to be Done, except the one that just started;
 * returns their keys. A memory whose ticket cannot be read is kept and named.
 */
async function forgetDoneTickets(
  root: string,
  provider: TicketProvider,
  started: string,
): Promise<string[]> {
  const deleted: string[] = [];
  let keys: string[] = [];
  try {
    keys = ticketsWithMemory(root).filter((key) => key !== started);
    if (!keys.length) return [];
    const files = new Map(provider.fileViews().map((t) => [t.key, t]));
    const board = new Map(
      (await provider.list({ includeDone: true, allIterations: true })).map((t) => [t.key, t]),
    );
    for (const key of keys) {
      const file = files.get(key);
      // A local file without a status would pass for a ticket that is still open.
      const status = provider.name === 'local' ? file?.frontMatter.status : board.get(key)?.status;
      if (!file) process.stderr.write(`kept the memory of ${key}: there is no such ticket here\n`);
      else if (!(TICKET_STATUSES as readonly unknown[]).includes(status)) {
        process.stderr.write(`kept the memory of ${key}: its status cannot be read\n`);
      } else if (status === 'Done' && forgetTicket(root, key)) deleted.push(key);
    }
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    process.stderr.write(
      'the memory of tickets that are Done was not looked for, so it is kept ' +
        `(${keys.join(', ') || 'all'}): ${reason}\n`,
    );
  }
  return deleted;
}

/** One line per piece of work: reference, state, branch, path. */
function renderPieces(key: string, pieces: PieceListing[]): string {
  if (!pieces.length) return `${key} has no sub task worktree.`;
  return pieces
    .map((p) =>
      [p.ref.padEnd(6), p.state.padEnd(10), p.branch ?? '-', p.path ?? '-']
        .concat(p.uncommitted ? ['(uncommitted changes)'] : [])
        .join('  '),
    )
    .join('\n');
}

export function registerTicketsCommand(program: Command) {
  const tickets = program
    .command('tickets')
    .description('Manage tickets and their sub tasks across the active provider (local / azure)')
    .hook('preAction', (_, command) => {
      if (writesTicket(command)) assertNotInPieceWorktree();
    });

  tickets
    .command('create')
    .description(
      'Create a ticket from a JSON draft, in the folder of an HLD that is ready for tickets',
    )
    .requiredOption('-f, --file <path>', 'JSON draft in the shape of a ticket')
    .requiredOption('--hld <id>', 'the approved HLD the ticket is created under')
    .option('--iteration <name>', 'assign to an iteration/sprint (azure only)')
    .option('--yes', 'execute remote mutations (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((o) =>
      guarded(async () => {
        const projectRoot = findProjectRoot(process.cwd());
        const provider = resolveProvider(process.cwd(), { yes: o.yes });
        const remote = provider.name !== 'local';
        // A preview creates nothing, so there is no ticket to schedule yet.
        const preview = remote && !o.yes;
        const created = await writeAndSchedule(
          provider,
          () =>
            provider.create(readDraft(String(o.file)), {
              hld: String(o.hld),
              author: gitAuthor(projectRoot),
            }),
          preview ? undefined : o.iteration,
        );
        out(created, o.json, () =>
          preview
            ? `(dry-run) would create ${created.key} — ${created.name}` +
              (o.iteration ? `, in iteration "${o.iteration}"` : '') +
              '\nRe-run with --yes to create it.'
            : `Created ${created.key} (${created.status}) — ${created.name}\n` +
              relative(projectRoot, created.path),
        );
      }),
    );

  tickets
    .command('list')
    .description('List open tickets (Done is fetched only with --all)')
    .option('-a, --all', 'include the Done column', false)
    .option(
      '--iteration <name>',
      'list one iteration/sprint instead of the current one (azure only)',
    )
    .option(
      '--all-iterations',
      'disable iteration filtering — list tickets from every sprint (azure only)',
      false,
    )
    .option('--json', 'machine-readable output', false)
    .action(async (o) => {
      const refs = await resolveProvider().list({
        includeDone: o.all,
        iteration: o.iteration,
        allIterations: o.allIterations,
      });
      out(refs, o.json, () => {
        const body = refs.length
          ? refs
              .map(
                (t) =>
                  `${t.key}  ${t.status.padEnd(12)}  ${t.hld ?? ''}  ${t.name}` +
                  (t.iteration ? `  [${t.iteration}]` : ''),
              )
              .join('\n')
          : 'No tickets.';
        // Say what is missing, or an empty-looking board reads as an empty board.
        return o.all ? body : `${body}\n(Done tickets not fetched — pass --all)`;
      });
    });

  tickets
    .command('iterations')
    .description('List all iterations/sprints (azure only)')
    .option('--json', 'machine-readable output', false)
    .action(async (o) => {
      const its = await resolveProvider().listIterations();
      out(its, o.json, () =>
        its.length
          ? its
              .map(
                (i) =>
                  `${i.current ? '* ' : '  '}${i.name}${i.startDate ? `  (${i.startDate} → ${i.endDate ?? '?'})` : ''}`,
              )
              .join('\n')
          : 'No iterations.',
      );
    });

  tickets
    .command('list-ready')
    .description('List tickets ready to start (no unmet dependency) + the blocked set')
    .option('--json', 'machine-readable output', false)
    .action(async (o) => {
      const res = await resolveProvider().listReady();
      out(res, o.json, () => {
        const ready = res.ready.map((t) => `  ${t.key}  ${t.name}`).join('\n') || '  (none)';
        const blocked =
          res.blocked
            .map((b) => `  ${b.ticket.key}  ${b.ticket.name}  ← ${b.blockedBy.join(', ')}`)
            .join('\n') || '  (none)';
        return `Ready:\n${ready}\n\nBlocked:\n${blocked}`;
      });
    });

  tickets
    .command('tree')
    .description(
      'Dependency tree of every not-done ticket, finishing tickets first, with its status',
    )
    .option('--json', 'machine-readable output', false)
    .action(async (o) => {
      const refs = await resolveProvider().list({ allIterations: true });
      const forest = buildDependencyForest(refs);
      out(forest.map(treeNodeToJson), o.json, () => renderForest(forest));
    });

  tickets
    .command('get <key>')
    // `show` is the name people reach for first; aliasing it beats answering a
    // guess with a bare `unknown command 'show'`.
    .alias('show')
    .description('Show one ticket (alias: show)')
    .option('--json', 'machine-readable output', false)
    .action(async (key, o) => {
      const t = await resolveProvider().get(key);
      if (!t) {
        process.stderr.write(`ticket ${key} not found\n`);
        process.exitCode = 1;
        return;
      }
      out(t, o.json, () => renderTicket(t, findProjectRoot(process.cwd())));
    });

  tickets
    .command('set-status <key> <status>')
    .description(`Transition a ticket (${TICKET_STATUSES.join(' | ')})`)
    .option('--yes', 'execute remote mutations (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((key, status, o) =>
      guarded(async () => {
        if (!TICKET_STATUSES.includes(status as TicketStatus)) {
          throw new Refused(`invalid status "${status}". One of: ${TICKET_STATUSES.join(', ')}`);
        }
        const cwd = process.cwd();
        const provider = resolveProvider(cwd, { yes: o.yes });
        const done = status === 'Done';
        const approver = done ? assertDoneApproved(cwd, key, provider.name) : undefined;
        const t = await provider.setStatus(key, status as TicketStatus, approver);
        if (!done || provider.dryRun) {
          out(t, o.json, () => `${t.key} → ${t.status}`);
          return;
        }
        consumeApproval(cwd, key, 'done');
        const memoryDeleted = forgetTicket(cwd, t.key) ? [t.key] : [];
        out({ ...t, memoryDeleted }, o.json, () =>
          [`${t.key} → ${t.status}`, ...memoryDeleted.map(memoryGone)].join('\n'),
        );
      }),
    );

  tickets
    .command('start <key>')
    .description(
      'Start a ticket whose dependencies are all Done: In progress, assigned to you on ' +
        'azure, on its slice/<key> branch — or an isolated worktree with --worktree',
    )
    .option(
      '--worktree',
      'create an isolated git worktree instead of checking out the branch in place',
      false,
    )
    .option(
      '--push',
      'also publish the branch with upstream tracking (`git push -u`) — a PR head ' +
        'must exist on the remote before `kodi pr create` can open against it',
      false,
    )
    .option('--remote <name>', 'remote --push targets', DEFAULT_REMOTE)
    .option(
      '--base <ref>',
      'base a NEW branch on this ref instead of sourceBranch or the current branch',
    )
    .option('--yes', 'execute remote mutations (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((key, o) =>
      guarded(async () => {
        const provider = resolveProvider(process.cwd(), { yes: o.yes });
        const before = await provider.get(key);
        if (!before) throw new Refused(`ticket ${key} not found`);
        // Refused before any branch is cut: a ticket that cannot start gets no branch.
        const blockers = (await Promise.all(before.dependsOn.map((d) => provider.get(d))))
          .filter((d): d is TicketView => d !== null && d.status !== 'Done')
          .map((d) => `${d.key} (${d.status})`);
        if (blockers.length) {
          throw new Refused(
            `${before.key} cannot start: it depends on ${blockers.join(', ')}, ` +
              'and each must be Done first',
          );
        }
        const cfg = loadBoardConfig(process.cwd());
        const root = findProjectRoot(process.cwd());
        const settings = o.worktree ? worktreeSettings(cfg) : undefined;
        const git = startSliceGit(before.key, {
          worktreesDir: cfg.worktreesDir ?? DEFAULT_WORKTREES_DIR,
          root,
          dryRun: !o.yes,
          sourceBranch: o.base ?? cfg.sourceBranch,
          push: o.push,
          remote: o.remote,
          worktree: o.worktree,
          ...(settings
            ? { prepare: (path) => prepareTicketWorktree(before.key, root, path, settings, !o.yes) }
            : {}),
        });
        const t = await provider.start(before.key);
        if (o.yes && git.worktreePath && provider.name === 'local') {
          await startCopy(root, git.worktreePath, before.key);
        }
        const memoryDeleted = o.yes ? await forgetDoneTickets(root, provider, t.key) : [];
        out(
          {
            ...t,
            branch: git.branch,
            worktreePath: git.worktreePath,
            pushed: git.pushed,
            memoryDeleted,
          },
          o.json,
          () =>
            [
              `${t.key} → ${t.status}`,
              git.worktreePath ? `worktree: ${git.worktreePath}` : `branch: ${git.branch}`,
              // A branch that exists only locally cannot be a PR head — say so at
              // `start`, rather than letting `pr create` be the one to discover it.
              git.pushed
                ? undefined
                : `(local only — push it before \`kodi pr create\`, or re-run with --push)`,
              ...memoryDeleted.map(memoryGone),
            ]
              .filter(Boolean)
              .join('\n'),
        );
      }),
    );

  tickets
    .command('delete <key>')
    .description('Delete a ticket')
    .option('--yes', 'execute remote mutations (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((key, o) =>
      guarded(async () => {
        await resolveProvider(process.cwd(), { yes: o.yes }).delete(key);
        out({ deleted: key }, o.json, () => `Deleted ${key}`);
      }),
    );

  tickets
    .command('next-id')
    .description('Compute the next ticket key')
    .option('--json', 'machine-readable output', false)
    .action(async (o) => {
      const id = await resolveProvider().nextId();
      out({ nextId: id }, o.json, () => id);
    });

  tickets
    .command('amend <key>')
    .description("Replace a ticket's content from a JSON draft, or schedule it in an iteration")
    .option('-f, --file <path>', 'JSON draft in the shape of a ticket')
    .option('--iteration <name>', 'assign to an iteration/sprint (azure only)')
    .option('--yes', 'execute remote mutations (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((key, o) =>
      guarded(async () => {
        if (!o.file && !o.iteration) throw new Refused('amend needs -f <draft> or --iteration');
        const provider = resolveProvider(process.cwd(), { yes: o.yes });
        const amend = async (): Promise<TicketView> => {
          const warn = (warnings: string[]) => {
            for (const w of warnings) process.stderr.write(`warning: ${w}\n`);
          };
          try {
            const { warnings, ...amended } = await provider.amend(key, readDraft(String(o.file)));
            warn(warnings);
            return amended;
          } catch (e) {
            if (e instanceof SubTasksNotLinked) warn(e.warnings);
            throw e;
          }
        };
        const t = o.file
          ? await writeAndSchedule(provider, amend, o.iteration)
          : await provider.setIteration(key, o.iteration);
        out(t, o.json, () => `Amended ${t.key}`);
      }),
    );

  tickets
    .command('link-pr <key> <pr>')
    .description('Record a pull request on the ticket')
    .option('--yes', 'execute remote mutations (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((key, pr, o) =>
      guarded(async () => {
        const t = await resolveProvider(process.cwd(), { yes: o.yes }).linkPr(key, pr);
        out(t, o.json, () => `${t.key} ↔ ${pr}`);
      }),
    );

  tickets
    .command('deps <key>')
    .description("Read a ticket's dependencies, or declare new ones with --add")
    .option('--add <key>', 'declare a dependency (repeatable)', collect, [])
    .option('--yes', 'execute remote mutations (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((key, o) =>
      guarded(async () => {
        const provider = resolveProvider(process.cwd(), { yes: o.yes });
        const t = o.add.length
          ? await provider.addDependencies(key, o.add)
          : await provider.get(key);
        if (!t) throw new Refused(`ticket ${key} not found`);
        out(t.dependsOn, o.json, () => `${t.key} deps: ${t.dependsOn.join(', ') || '(none)'}`);
      }),
    );

  tickets
    .command('hand-off <key>')
    .description(
      'End of slice: move to To review and optionally record the PR. Every sub task ' +
        'must be done. Idempotent on a ticket already in To review',
    )
    .option('--pr <ref>', 'record the PR at hand-off (same bookkeeping as link-pr)')
    .option('--yes', 'execute remote mutations (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((key, o) =>
      guarded(async () => {
        const provider = resolveProvider(process.cwd(), { yes: o.yes });
        const ref: string | undefined = o.pr;
        const t = await provider.setStatus(key, 'To review');
        if (ref) await provider.linkPr(key, ref);
        out(t, o.json, () => `${t.key} → ${t.status}${ref ? ` (PR ${ref})` : ''}`);
      }),
    );

  const subtask = tickets
    .command('subtask')
    .description('The sub tasks of a ticket: the steps of its work, each with what it depends on');

  subtask
    .command('add <key> <text>')
    .description('Append a sub task, with the next ST-NN ID and the status todo')
    .option(
      '--depends-on <ST-NN>',
      'a sub task of the ticket that must be done first (repeatable)',
      collect,
      [],
    )
    .option('--yes', 'execute remote mutations (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((key, text, o) =>
      guarded(async () => {
        const t = await resolveProvider(process.cwd(), { yes: o.yes }).addSubTask(
          key,
          text,
          o.dependsOn,
        );
        const added = t.subTasks[t.subTasks.length - 1];
        out(
          t,
          o.json,
          () => `${t.key} ${added.id} (${subTaskLabel(added.status)}) — ${added.subTask}`,
        );
      }),
    );

  subtask
    .command('list-ready <key>')
    .description('List the sub tasks that can start, then what each of the others waits on')
    .option('--json', 'machine-readable output', false)
    .action((key, o) =>
      guarded(async () => {
        const t = await resolveProvider().get(key);
        if (!t) throw new Refused(`ticket ${key} not found`);
        const readiness = subTaskReadiness(t.subTasks);
        out(readiness, o.json, () => renderReadiness(readiness));
      }),
    );

  subtask
    .command('set <key> <subtask> <status>')
    .description(`Set a sub task's status (${SUB_TASK_STATUSES.join(' | ')})`)
    .option('--yes', 'execute remote mutations (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((key, id, status, o) =>
      guarded(async () => {
        const t = await resolveProvider(process.cwd(), { yes: o.yes }).setSubTask(
          key,
          id,
          String(status).toLowerCase() as SubTaskStatus,
        );
        out(
          t,
          o.json,
          () => `${t.key} ${String(id).toUpperCase()} → ${String(status).toLowerCase()}`,
        );
      }),
    );

  registerWorktreeCommands(tickets);

  return tickets;
}

/** The ticket and the repository a worktree command works on. */
async function worktreeContext(key: string) {
  const cwd = process.cwd();
  const t = await resolveProvider(cwd).get(key);
  if (!t) throw new Refused(`ticket ${key} not found`);
  const cfg = loadBoardConfig(cwd);
  return { t, cfg, repo: openRepo(findProjectRoot(cwd), cfg) };
}

function registerWorktreeCommands(tickets: Command): void {
  const worktree = tickets
    .command('worktree')
    .description(
      'The worktree each sub task is built in: ST-NN, FIX-NN for a fix of the final review, ' +
        'or WHOLE for a ticket with no sub task',
    );

  worktree
    .command('add <key> <ref>')
    .description(
      "Cut, or reuse, a sub task's temporary branch and worktree from slice/<key>, and prepare it",
    )
    .option('--yes', 'execute the git steps and the preparation (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((key, ref, o) =>
      guarded(async () => {
        const { t, cfg, repo } = await worktreeContext(key);
        const p = addPiece(repo, cfg, t, ref, { dryRun: !o.yes });
        out(
          { ...p, ...(o.yes ? {} : { dryRun: true }) },
          o.json,
          () =>
            `${o.yes ? '' : '(dry-run) '}${t.key} ${p.ref}\n` +
            `worktree: ${p.path}\nbranch: ${p.branch}`,
        );
      }),
    );

  worktree
    .command('merge <key> <ref>')
    .description(
      'Put approved work on slice/<key> as one squash commit, then remove its worktree and branch',
    )
    .requiredOption('--commit <sha>', 'the approved commit: the tip of the temporary branch')
    .option('--yes', 'execute the git steps (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((key, ref, o) =>
      guarded(async () => {
        const { t, repo } = await worktreeContext(key);
        const { warning, ...m } = mergePiece(repo, t, ref, String(o.commit), { dryRun: !o.yes });
        if (warning) process.stderr.write(`${warning}\n`);
        const slice = sliceBranchName(t.key);
        const gone = m.removed.join(', ') || '(nothing)';
        out(
          { ...m, ...(warning ? { warning } : {}), ...(o.yes ? {} : { dryRun: true }) },
          o.json,
          () => {
            const on = `${slice}${m.commit ? ` (${m.commit.slice(0, 7)})` : ''}`;
            if (!o.yes) {
              return (
                `(dry-run) would ${m.already ? 'find' : 'merge'} ${m.ref} ` +
                `${m.already ? 'on' : 'into'} ${on}\nand remove: ${gone}`
              );
            }
            return `${m.ref} ${m.already ? 'was already on' : '→'} ${on}\nremoved: ${gone}`;
          },
        );
      }),
    );

  worktree
    .command('remove <key> <ref>')
    .description('Remove a worktree and its temporary branch, unless they hold unmerged work')
    .option('--discard', 'lose the work that is not on slice/<key>, for good', false)
    .option('--yes', 'execute the git steps (default: dry-run)', false)
    .option('--json', 'machine-readable output', false)
    .action((key, ref, o) =>
      guarded(async () => {
        const { t, repo } = await worktreeContext(key);
        const r = removeWork(repo, t, ref, { dryRun: !o.yes, discard: o.discard });
        out({ ...r, ...(o.yes ? {} : { dryRun: true }) }, o.json, () => {
          if (!r.removed.length) return `${r.ref} has no worktree and no temporary branch`;
          return `${o.yes ? 'removed' : '(dry-run) would remove'}: ${r.removed.join(', ')}`;
        });
      }),
    );

  worktree
    .command('list <key>')
    .description("List a ticket's worktrees, temporary branches and merged work, with their state")
    .option('--json', 'machine-readable output', false)
    .action((key, o) =>
      guarded(async () => {
        const id = parseId(key);
        if (id?.kind !== 'ticket') throw new Refused(`${key} is not a ticket key`);
        const cwd = process.cwd();
        const pieces = listPieces(openRepo(findProjectRoot(cwd), loadBoardConfig(cwd)), id.id);
        out(pieces, o.json, () => renderPieces(id.id, pieces));
      }),
    );
}

/**
 * Done is the human's sign-off on merge: it needs the approval token of the human's
 * answer to the Done question. A local ticket also records its approver, so an unset
 * git identity refuses here, before anything is written. Returns the approver to
 * record, or undefined on a provider that records none.
 */
export function assertDoneApproved(
  cwd: string,
  key: string,
  provider: string,
): ApproverFields | undefined {
  const check = checkApproval(cwd, key, 'done');
  if (!check.ok) {
    throw new Refused(
      check.message.replace(/^refused: /, "refused: Done is the human's sign-off on merge — "),
    );
  }
  if (provider !== 'local') return undefined;
  const approver = approverFields(cwd, check.token.id);
  if (!approver.ok) throw new Refused(approver.message);
  return approver.fields;
}

function collect(value: string, previous: string[]): string[] {
  return previous.concat([value]);
}

/**
 * A node in the not-done dependency forest built by {@link buildDependencyForest}.
 * The forest reads bottom-up: a root is a ticket nothing else waits on, and a
 * node's children are the tickets it depends on. `base` marks a dependency-free
 * ticket (nothing left to do before it — a "start here" ticket). Every ticket
 * appears exactly once; `after` lists its not-done dependencies already placed
 * elsewhere in the forest, so no edge is lost.
 */
export interface TreeNode {
  ref: TicketRef;
  children: TreeNode[];
  base: boolean;
  after: string[];
}

/** Numeric-aware key sort so `TASK-0002` < `TASK-0010`. */
function byKeyNumeric(a: TicketRef, b: TicketRef): number {
  return a.key.localeCompare(b.key, undefined, { numeric: true });
}

/**
 * Build the not-done dependency forest, bottom-up: each root is a ticket no other
 * not-done ticket depends on (a finishing ticket), and beneath every ticket hang
 * the tickets it depends on. A dependency already Done is satisfied and creates no
 * edge, so a ticket whose blockers are all Done is a leaf marked `base`. Done
 * tickets are excluded entirely. Dependencies are walked longest chain first, so
 * the critical path reads as one straight line, and a ticket already placed is not
 * shown again — it is named in the dependent's `after` instead. Any node left
 * unreachable by a dependency cycle is still surfaced as a pseudo-root.
 */
export function buildDependencyForest(refs: TicketRef[]): TreeNode[] {
  const active = refs.filter((t) => t.status !== 'Done');
  const byKey = new Map(active.map((t) => [t.key, t]));
  const deps = new Map<string, TicketRef[]>();
  const dependents = new Set<string>();
  for (const t of active) {
    // dep Done / unknown → not a tree edge
    const own = [...new Set(t.dependsOn)].flatMap((d) => byKey.get(d) ?? []);
    deps.set(t.key, own);
    for (const d of own) dependents.add(d.key);
  }

  // Longest not-done chain beneath a ticket; a cycle counts as a dead end.
  const depthMemo = new Map<string, number>();
  const depth = (key: string): number => {
    const known = depthMemo.get(key);
    if (known !== undefined) return known;
    depthMemo.set(key, 0);
    const d = Math.max(-1, ...deps.get(key)!.map((r) => depth(r.key))) + 1;
    depthMemo.set(key, d);
    return d;
  };
  const longestFirst = (a: TicketRef, b: TicketRef) =>
    depth(b.key) - depth(a.key) || byKeyNumeric(a, b);

  const seen = new Set<string>();
  const build = (ref: TicketRef): TreeNode => {
    seen.add(ref.key);
    const own = deps.get(ref.key)!;
    const children: TreeNode[] = [];
    const after: string[] = [];
    for (const d of own.slice().sort(longestFirst)) {
      if (seen.has(d.key)) after.push(d.key);
      else children.push(build(d));
    }
    return {
      ref,
      children,
      base: own.length === 0,
      after: after.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    };
  };

  const roots = active.filter((t) => !dependents.has(t.key)).sort(byKeyNumeric);
  const forest = roots.map(build);
  // Cycle survivors (never reached from a root) — surface rather than drop them.
  for (const ref of active.slice().sort(byKeyNumeric))
    if (!seen.has(ref.key)) forest.push(build(ref));
  return forest;
}

/** One tree line: `<key>  (<status>)  <name>` plus a base annotation. */
function formatTreeNode(node: TreeNode): string {
  let line = `${node.ref.key}  (${node.ref.status})  ${node.ref.name}`;
  if (node.base) line += node.ref.status === 'Pending' ? '  [BASE] ◄ start here' : '  [BASE]';
  return line;
}

/** Heading of the rendered tree: it reads bottom to top, last ticket first. */
export const TREE_HEADING =
  'Bottom to top: each finishing ticket first, with the tickets it depends on nested beneath it.';

/** Render the forest with box-drawing branches (`├─`/`└─`/`│`). */
export function renderForest(forest: TreeNode[]): string {
  if (forest.length === 0) return 'No not-done tickets to show.';
  const lines: string[] = [TREE_HEADING, ''];
  const walk = (node: TreeNode, prefix: string, isLast: boolean) => {
    lines.push(`${prefix}${isLast ? '└─ ' : '├─ '}${formatTreeNode(node)}`);
    const childPrefix = `${prefix}${isLast ? '   ' : '│  '}`;
    node.children.forEach((c, i) => walk(c, childPrefix, i === node.children.length - 1));
  };
  forest.forEach((n, i) => walk(n, '', i === forest.length - 1));
  return lines.join('\n');
}

/** Serialize a forest node to the nested `--json` shape (mirrors the visual tree). */
function treeNodeToJson(node: TreeNode): unknown {
  return {
    key: node.ref.key,
    status: node.ref.status,
    name: node.ref.name,
    base: node.base,
    ...(node.after.length ? { after: node.after } : {}),
    children: node.children.map(treeNodeToJson),
  };
}
