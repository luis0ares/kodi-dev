import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** A CLAUDE.md carrying a kodi-gate block with every key the parser reads. */
export const GATE_CLAUDE_MD = [
  '# Project',
  '',
  '```kodi-gate',
  'full: make ci',
  'heavy: [make gate-backend]',
  'scoped:',
  '  - name: backend',
  "    paths: ['backend/**/*.py']",
  '    cwd: backend',
  '    run: ruff check {files} && pytest -q {tests}',
  '  - name: types',
  "    paths: ['frontend/**/*.{ts,tsx}']",
  '    run: tsc --noEmit',
  'format:',
  "  - paths: ['*.md']",
  '    run: prettier --write {files}',
  '```',
  '',
].join('\n');

/** A fresh repository on `main` with one commit holding {@link GATE_CLAUDE_MD}. */
export function gitRepo(claudeMd = GATE_CLAUDE_MD): string {
  const dir = mkdtempSync(join(tmpdir(), 'kodi-gate-'));
  const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@example.com');
  git('config', 'user.name', 't');
  writeFileSync(join(dir, 'CLAUDE.md'), claudeMd);
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  return dir;
}
