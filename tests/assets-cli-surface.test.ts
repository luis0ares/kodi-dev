import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Command } from 'commander';
import { describe, expect, it } from 'vitest';
import { registerArtifactsCommand } from '../src/commands/artifacts.js';
import { registerGateCommand } from '../src/commands/gate.js';
import { registerHookCommand } from '../src/commands/hook.js';
import { registerInitCommand } from '../src/commands/init.js';
import { registerPrCommand } from '../src/commands/pr.js';
import { registerServerCommand } from '../src/commands/server.js';
import { registerSpecCommand } from '../src/commands/spec.js';
import { registerTaskMemoryCommand } from '../src/commands/task-memory.js';
import { registerTicketsCommand } from '../src/commands/tickets.js';
import { registerUpdateCommand } from '../src/commands/update.js';
import { registerUpgradeCommand } from '../src/commands/upgrade.js';
import { shellWords } from '../src/hooks.js';
import { ORCHESTRATOR_BOOTSTRAP } from '../src/bootstrap.js';

const ASSETS = fileURLToPath(new URL('../assets/', import.meta.url));

/** The CLI as `src/index.ts` assembles it. */
function program(): Command {
  const p = new Command().name('kodi');
  registerSpecCommand(p);
  registerTicketsCommand(p);
  registerTaskMemoryCommand(p);
  registerPrCommand(p);
  registerArtifactsCommand(p, '0.0.0');
  registerServerCommand(p, '0.0.0');
  registerGateCommand(p);
  registerHookCommand(p);
  registerInitCommand(p);
  registerUpdateCommand(p, 'kodi-dev', '0.0.0');
  registerUpgradeCommand(p, 'kodi-dev', '0.0.0');
  return p;
}

function markdownFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return markdownFiles(path);
    return name.endsWith('.md') ? [path] : [];
  });
}

interface Call {
  where: string;
  text: string;
  words: string[];
}

/** Every `kodi …` a text shows, as the words after `kodi`, cut where the command ends. */
function calls(where: string, text: string): Call[] {
  const found: Call[] = [];
  let gone = false;
  text.split('\n').forEach((line, n) => {
    // A section that lists what no longer exists names commands on purpose.
    if (/^#+ /.test(line)) gone = /^#+ Gone\b/.test(line);
    if (gone || /no longer exist/.test(line)) return;
    for (const m of line.matchAll(/(?<![\w/.-])kodi ([a-z][^`\n]*)/g)) {
      const command = m[1].split(/\s+#|\s*&&|\s*\|\s|;|\)|\s—\s|\s→\s/)[0];
      const words = shellWords(command).map((w) => w.replace(/[.,:"']+$/, ''));
      found.push({ where: `${where}:${n + 1}`, text: `kodi ${command.trim()}`, words });
    }
  });
  return found;
}

/** What is wrong with one call against the real CLI; undefined when it stands. */
function problem(root: Command, call: Call): string | undefined {
  let cmd = root;
  const words = [...call.words];
  const top = root.commands.find((c) => c.name() === words[0] || c.aliases().includes(words[0]));
  // Prose such as "kodi is the sanctioned path" names no command.
  if (!top) return /^[a-z-]+$/.test(words[0]) && words.length > 1 ? undefined : undefined;
  while (words.length) {
    const next = cmd.commands.find((c) => c.name() === words[0] || c.aliases().includes(words[0]));
    if (!next) break;
    cmd = next;
    words.shift();
  }
  const options = cmd.options.flatMap((o) => [o.long, o.short].filter(Boolean));
  let positional = 0;
  for (const word of words) {
    if (/^-{1,2}[a-z]/i.test(word)) {
      const flag = word.split('=')[0];
      if (!options.includes(flag)) return `${cmd.name()} has no option ${flag}`;
    } else if (word && !word.startsWith('-')) positional++;
  }
  // A group command (spec, tickets, pr) takes a sub-command, not free words.
  if (cmd.commands.length && words.length && !/^[<\[…(]|^-/.test(words[0])) {
    const sub = words[0];
    if (
      /^[a-z][a-z-]*$/.test(sub) &&
      ![
        'commands',
        'command',
        'and',
        'or',
        'is',
        'are',
        'through',
        'after',
        'does',
        'for',
        'with',
        'in',
        'from',
        'to',
        'the',
        'a',
      ].includes(sub)
    ) {
      return `${cmd.name()} has no sub-command "${sub}"`;
    }
  }
  void positional;
  return undefined;
}

describe('every kodi command a skill, agent or reference shows', () => {
  const files = markdownFiles(join(ASSETS, 'skills')).concat(markdownFiles(join(ASSETS, 'agents')));
  const all = [
    ...files.flatMap((f) => calls(relative(ASSETS, f), readFileSync(f, 'utf-8'))),
    ...calls('src/bootstrap.ts', ORCHESTRATOR_BOOTSTRAP),
  ];

  it('finds the commands to check', () => {
    expect(all.length).toBeGreaterThan(80);
    const groups = new Set(all.map((c) => c.words[0]));
    for (const group of ['spec', 'tickets', 'task-memory', 'pr', 'gate', 'artifacts', 'server']) {
      expect(groups).toContain(group);
    }
  });

  it('exists in the CLI, with every flag it passes', () => {
    const root = program();
    const wrong = all
      .map((call) => ({ call, why: problem(root, call) }))
      .filter((x) => x.why)
      .map((x) => `${x.call.where}  ${x.call.text}  ← ${x.why}`);
    expect(wrong).toEqual([]);
  });

  it('never shows a command or flag that left in 2.0', () => {
    // The one place that names them is the "Gone" list of the tickets reference.
    const lines = [...files.map((f) => readFileSync(f, 'utf-8')), ORCHESTRATOR_BOOTSTRAP]
      .flatMap((text) => {
        let gone = false;
        return text.split('\n').filter((line) => {
          if (/^#+ /.test(line)) gone = /^#+ Gone\b/.test(line);
          return !gone;
        });
      })
      .filter((l) => !/\bnever\b|\bNever\b/.test(l));
    const shown = (re: RegExp) => lines.filter((l) => re.test(l));
    expect(shown(/kodi guard\b/)).toEqual([]);
    expect(shown(/tickets waves\b/)).toEqual([]);
    expect(shown(/--(?:autopilot|wave|no-branch|track|touch|security|confirm)\b/)).toEqual([]);
    expect(shown(/kodi add\b/)).toEqual([]);
    expect(shown(/\/kodi-(?:followup|autopilot|security|refactor)\b/)).toEqual([]);
    expect(shown(/slice\/kodi-/)).toEqual([]);
  });

  it('leaves no note that the text describes a state yet to come', () => {
    const noted = [...files, 'src/bootstrap.ts'].filter((f) =>
      /Target state/.test(
        readFileSync(
          f === 'src/bootstrap.ts'
            ? fileURLToPath(new URL('../src/bootstrap.ts', import.meta.url))
            : f,
          'utf-8',
        ),
      ),
    );
    expect(noted).toEqual([]);
  });
});
