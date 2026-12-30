# kodi.dev

The `kodi` CLI (TypeScript, Node, pnpm, tsup, commander, zod, vitest) and its board
(`board/`, Next.js, its own eslint and vitest). The skills, agents and templates it
installs live in `assets/`.

## Gate

`kodi gate --scoped` runs the checks for the paths a change touched. The full gate is
`make check`; a human runs it by hand.

```kodi-gate
full: make check
scoped:
  - name: cli lint and tests
    paths: ['src/**/*.ts', 'tests/**/*.ts']
    run: pnpm exec eslint {files} && pnpm exec vitest related --run {files}
  - name: typecheck
    paths: ['src/**/*.ts', 'tests/**/*.ts', 'tsconfig.json']
    run: pnpm typecheck
  - name: prettier
    paths: ['**/*']
    run: pnpm exec prettier --check --ignore-unknown {files}
  - name: board lint and tests
    paths: ['board/**/*.ts', 'board/**/*.tsx']
    cwd: board
    run: pnpm exec eslint {files} && pnpm exec vitest related --run {files}
format:
  - name: prettier
    paths: ['**/*']
    run: pnpm exec prettier --write --ignore-unknown {files}
```
