import { readFileSync } from 'node:fs';
import { Argument, Command } from 'commander';
import { findProjectRoot } from '../config.js';
import { formatCreated } from '../spec/dates.js';
import { Refused } from '../spec/lifecycle.js';
import {
  addEntry,
  ENTRY_TYPES,
  escalateDoubt,
  listEntries,
  listNewEntries,
  type MemoryEntry,
} from '../task-memory.js';

const ACTIONS = ['add', 'list', 'escalate'] as const;
type Action = (typeof ACTIONS)[number];

interface Options {
  as?: string;
  type?: string[];
  about?: string;
  critical?: boolean;
  file?: string;
  answers?: string;
  replaces?: string;
  author?: string[];
  unanswered?: boolean;
  new?: boolean;
  json?: boolean;
}

/** The options each action takes, besides `--json`. */
const OPTIONS: Record<Action, ReadonlyArray<keyof Options>> = {
  add: ['as', 'type', 'about', 'critical', 'file', 'answers', 'replaces'],
  list: ['as', 'type', 'about', 'critical', 'author', 'unanswered', 'new'],
  escalate: ['as'],
};

const collect = (value: string, previous: string[] = []) => [...previous, value];

/** The number of an entry, as `7` or `#7`. */
function entryNumber(value: string, what: string): number {
  const m = /^#?([1-9]\d{0,8})$/.exec(value);
  if (!m) throw new Refused(`${what} needs the number of an entry, not "${value}"`);
  return Number(m[1]);
}

function entryText(text: string | undefined, file: string | undefined): string {
  if (file === undefined) return text ?? '';
  if (text !== undefined) throw new Refused('give the text or -f <file>, not both');
  try {
    return readFileSync(file, 'utf-8');
  } catch (e) {
    throw new Refused(`cannot read the text ${file}: ${e instanceof Error ? e.message : e}`);
  }
}

/** One entry for a human: a line on what it is and where it stands, then its text, indented. */
function renderEntry(e: MemoryEntry): string {
  const state = [
    ...(e.critical ? ['critical'] : []),
    ...(e.unanswered ? ['unanswered'] : []),
    ...(e.answered_by === null ? [] : [`answered by #${e.answered_by}`]),
    ...(e.answers === null ? [] : [`answers #${e.answers}`]),
    ...(e.replaces === null ? [] : [`replaces #${e.replaces}`]),
    ...(e.replaced_by === null ? [] : [`replaced by #${e.replaced_by}`]),
  ].join(', ');
  const head = [
    `#${e.number} ${e.type}`,
    e.author,
    ...(e.about === null ? [] : [`about ${e.about}`]),
    formatCreated(new Date(e.recorded_at)).slice(0, 'YYYY-MM-DD HH:MM'.length),
    ...(state ? [state] : []),
  ].join('  ');
  return [head, ...e.text.split(/\r\n|\r|\n/).map((line) => (line ? `  ${line}` : ''))].join('\n');
}

function add(root: string, ticket: string, value: string | undefined, o: Options): MemoryEntry {
  const [type, ...others] = o.type ?? [];
  if (type === undefined) throw new Refused(`add needs --type: ${ENTRY_TYPES.join(', ')}`);
  if (others.length) throw new Refused('add takes one --type');
  return addEntry(root, ticket, {
    author: o.as,
    type,
    text: entryText(value, o.file),
    about: o.about,
    answers: o.answers === undefined ? undefined : entryNumber(o.answers, '--answers'),
    replaces: o.replaces === undefined ? undefined : entryNumber(o.replaces, '--replaces'),
    critical: o.critical,
  });
}

function list(root: string, ticket: string, value: string | undefined, o: Options): MemoryEntry[] {
  if (value !== undefined) throw new Refused(`list takes no "${value}": use its filters`);
  const filter = {
    types: o.type,
    authors: o.author,
    about: o.about,
    unanswered: o.unanswered,
    critical: o.critical,
  };
  if (o.new) return listNewEntries(root, ticket, o.as, filter);
  if (o.as !== undefined) throw new Refused('on list, --as goes with --new: filter with --author');
  return listEntries(root, ticket, filter);
}

function escalate(root: string, ticket: string, value: string | undefined, o: Options) {
  if (value === undefined) throw new Refused('escalate needs the number of a doubt');
  return escalateDoubt(root, ticket, entryNumber(value, 'escalate'), o.as);
}

/** Run an action; returns what it prints. */
function run(ticket: string, action: Action, value: string | undefined, o: Options): string {
  const misfit = (Object.keys(o) as Array<keyof Options>).find(
    (name) => name !== 'json' && !OPTIONS[action].includes(name),
  );
  if (misfit) throw new Refused(`--${misfit} does not apply to ${action}`);
  const root = findProjectRoot(process.cwd());
  if (action === 'list') {
    const entries = list(root, ticket, value, o);
    if (o.json) return JSON.stringify(entries);
    return entries.length ? entries.map(renderEntry).join('\n\n') : 'no entries';
  }
  const entry = (action === 'add' ? add : escalate)(root, ticket, value, o);
  if (o.json) return JSON.stringify(entry);
  return action === 'add' ? `#${entry.number} recorded` : `#${entry.number} is critical`;
}

export function registerTaskMemoryCommand(program: Command) {
  program
    .command('task-memory')
    .description('Record and read what the agents that build one ticket share')
    .argument('<ticket>', 'the ticket, such as TASK-0012')
    .addArgument(new Argument('<action>', 'what to do').choices(ACTIONS))
    .argument('[value]', 'add: the text of the entry; escalate: the number of the doubt')
    .allowExcessArguments(false)
    .option('--as <author>', 'who records or reads: session, judge or engineer:<ref>')
    .option('--type <type>', `${ENTRY_TYPES.join(', ')} (on list, a repeatable filter)`, collect)
    .option('--about <ref>', 'the piece of work it concerns: ST-NN, FIX-NN or WHOLE')
    .option('--critical', 'add: a doubt only the human settles; list: only critical doubts')
    .option('-f, --file <path>', 'add: take the text from a file')
    .option('--answers <number>', 'add: the doubt an answer answers')
    .option('--replaces <number>', 'add: the contract or decision this one takes the place of')
    .option('--author <author>', 'list: only entries of this author (repeatable)', collect)
    .option('--unanswered', 'list: only doubts that wait for an answer')
    .option('--new', "list: only what was recorded or escalated since --as's last --new read")
    .option('--json', 'machine-readable output')
    .addHelpText(
      'after',
      [
        '',
        'Examples:',
        '  kodi task-memory TASK-0012 add --as engineer:ST-02 --type doubt "Which port?"',
        '  kodi task-memory TASK-0012 add --as judge --type answer --answers 7 "8080"',
        '  kodi task-memory TASK-0012 escalate 7 --as judge',
        '  kodi task-memory TASK-0012 list --unanswered --json',
        '  kodi task-memory TASK-0012 list --new --as engineer:ST-02',
      ].join('\n'),
    )
    .action((ticket: string, action: Action, value: string | undefined, o: Options) => {
      try {
        process.stdout.write(`${run(ticket, action, value, o)}\n`);
      } catch (e) {
        if (!(e instanceof Refused)) throw e;
        process.stderr.write(`${e.message}\n`);
        process.exitCode = 1;
      }
    });
}
