import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ORCHESTRATOR_BOOTSTRAP } from '../src/bootstrap.js';

const ASSETS = fileURLToPath(new URL('../assets/', import.meta.url));
const README = fileURLToPath(new URL('../README.md', import.meta.url));

function markdownFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return markdownFiles(path);
    return name.endsWith('.md') ? [path] : [];
  });
}

const shipped = markdownFiles(join(ASSETS, 'skills'))
  .concat(markdownFiles(join(ASSETS, 'agents')))
  .map((f) => ({ where: relative(ASSETS, f), text: readFileSync(f, 'utf-8') }));

const skill = (name: string) =>
  readFileSync(join(ASSETS, 'skills', name, 'SKILL.md'), 'utf-8').replace(/\s+/g, ' ');

const OPTIONS: Record<string, string> = {
  approve: 'Approve | Change it | Not now (Recommended)',
  done: 'Approve | Change it | Not now (Recommended)',
  reopen: 'Reopen | Not now',
};

interface Question {
  where: string;
  action: string;
  id: string;
  header: string | undefined;
  lines: string[];
  options: string | undefined;
}

/** Every approval question a skill shows, read from its header-question-options block. */
function questions(): Question[] {
  return shipped.flatMap(({ where, text }) => {
    const lines = text.split('\n').map((l) => l.trim());
    return lines.flatMap((line, i) => {
      const m = /^question:\s+\[kodi-approval\] (\S+) (\S+)$/.exec(line);
      if (!m) return [];
      const header = /^header:\s+(\S+)$/.exec(lines[i - 1] ?? '')?.[1];
      const options = /^options:\s+(.+)$/.exec(lines[i + 5] ?? '')?.[1];
      return [{ where, action: m[1], id: m[2], header, lines: lines.slice(i + 1, i + 5), options }];
    });
  });
}

describe('the approval question the skills ask', () => {
  // The generic template in the kodi-cli skill holds placeholders, not an action.
  const all = questions().filter((q) => !q.action.startsWith('<'));

  it('is shown for approve, reopen and done', () => {
    expect(new Set(all.map((q) => q.action))).toEqual(new Set(['approve', 'reopen', 'done']));
  });

  it('puts the ID in the header and the marker, action and ID on the first line', () => {
    for (const q of all) {
      expect(q.header, q.where).toBe(q.id);
      expect(['approve', 'reopen', 'done'], q.where).toContain(q.action);
    }
  });

  it('follows the first line with the title, status, open questions and path', () => {
    for (const q of all) {
      expect(
        q.lines.map((l) => l.split(':')[0]),
        q.where,
      ).toEqual(['Title', 'Status', 'Open questions', 'Path']);
    }
  });

  it('offers exactly the options of its action', () => {
    for (const q of all) expect(q.options, `${q.where} ${q.action}`).toBe(OPTIONS[q.action]);
  });

  it('is shown by every skill that leads to a human-only step', () => {
    const asking = new Set(all.map((q) => q.where.split('/').slice(0, 2).join('/')));
    for (const s of ['kodi-plan', 'kodi-clarify', 'kodi-discover', 'kodi-reconciliate']) {
      expect(asking).toContain(`skills/${s}`);
    }
    expect(all.some((q) => q.where === 'skills/kodi-build/SKILL.md' && q.action === 'done')).toBe(
      true,
    );
    expect(all.some((q) => q.action === 'reopen')).toBe(true);
  });

  it('is described once, with the command each approving answer runs', () => {
    const cli = skill('kodi-cli');
    expect(cli).toContain('## The approval question');
    expect(cli).toContain('`kodi spec set-status <ID> approved`');
    expect(cli).toContain('`kodi spec set-status <HLD-ID> draft`');
    expect(cli).toContain('`kodi tickets set-status <key> Done --yes`');
    expect(cli).toContain('One call holds up to 4');
    expect(cli).toContain('ADRs, then PRDs, then FDDs');
  });
});

describe('what the skills do with the answer', () => {
  it('kodi-plan checks the git identity before the investigator runs', () => {
    const plan = skill('kodi-plan');
    const check = plan.indexOf('git config user.email');
    expect(check).toBeGreaterThan(-1);
    expect(check).toBeLessThan(plan.indexOf('spawn `plan-investigator`'));
  });

  it('kodi-plan applies approvals in dependency order and loops on Change it', () => {
    const plan = skill('kodi-plan');
    expect(plan).toContain('the ADRs first, then the PRDs, then the FDDs');
    expect(plan).toContain('up to four per `AskUserQuestion` call');
    expect(plan).toMatch(
      /`Change it`\*\* → ask what to change, move it back \(`kodi spec set-status <ID> draft`\)/,
    );
    expect(plan).toContain('The HLD stays `draft` throughout');
    expect(plan).toContain('**`Not now`** → stop. The HLD stays `draft`.');
  });

  it('kodi-build turns Change it on Done into a sub task and keeps the ticket in To review', () => {
    const build = skill('kodi-build');
    expect(build).toContain('`kodi tickets subtask add <key> "<note>" --yes`');
    expect(build).toContain('The ticket stays in `To review`');
    expect(build).toContain('run `kodi tickets set-status <key> Done --yes` yourself');
  });

  it('runs the command on the approving answer instead of handing it to the human', () => {
    for (const s of ['kodi-plan', 'kodi-clarify', 'kodi-discover', 'kodi-reconciliate']) {
      const text = skill(s);
      expect(text, s).toMatch(/run `kodi spec set-status <(?:HLD-)?ID> approved` yourself/);
      expect(text, s).not.toMatch(/give (?:them|the human) the (?:approval )?commands?/i);
    }
  });
});

describe('session laws and the README', () => {
  const law2 = ORCHESTRATOR_BOOTSTRAP.split('\n2. ')[1].split('\n3. ')[0].replace(/\s+/g, ' ');

  it('law 2 says the human approves by answering and the session runs the command', () => {
    expect(law2).toContain('ask the approval question with AskUserQuestion');
    expect(law2).toContain('never skip it');
    expect(law2).toContain('The human approves by answering it');
    expect(law2).toContain('you run the command yourself');
    expect(law2).toContain('not an agent with a shell');
  });

  it('the everyday flow runs the approval and Done commands on the human answer', () => {
    const flow = ORCHESTRATOR_BOOTSTRAP.replace(/\s+/g, ' ');
    const steps = [
      '`kodi init`',
      '`/kodi-discover`',
      '`/kodi-plan <story>`',
      '`/kodi-clarify <HLD-ID>`',
      "answers Approve to the HLD's approval question and you run `kodi spec set-status <HLD-ID> approved`",
      '`/kodi-plan <HLD-ID>`',
      'approves each derived artifact the same way',
      '`/kodi-tasks <HLD-ID>`',
      '`/kodi-build <ticket>`',
      "answers Approve to the ticket's Done question and you run `kodi tickets set-status <key> Done`",
    ];
    const at = steps.map((s) => flow.indexOf(s, flow.indexOf('The everyday flow')));
    expect(at.every((n) => n > -1)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('the README shows the question and states the threat model', () => {
    const readme = readFileSync(README, 'utf-8').replace(/\s+/g, ' ');
    expect(readme).toContain('[kodi-approval] approve HLD-0002');
    expect(readme).toContain("an agent's habit of approving its own work");
    expect(readme).toContain('It does not stop an agent with a shell');
  });
});
