import { describe, expect, it, vi } from 'vitest';
import {
  assertGitRepo,
  branchExists,
  gitArgs,
  remoteBranchExists,
  sliceBranchName,
  startSliceGit,
  type StartGitDeps,
} from '../src/git.js';

/** Every startSliceGit call now preflights `assertGitRepo` through `read`; the
 * default stub answers "yes, a repo" so each test asserts only what it is about. */
function deps(over: StartGitDeps = {}): StartGitDeps {
  return { read: () => 'true', ...over };
}

describe('sliceBranchName', () => {
  it('puts the ticket key, in lower case, under slice/', () => {
    expect(sliceBranchName('TASK-0003')).toBe('slice/task-0003');
    expect(sliceBranchName('task-0012')).toBe('slice/task-0012');
  });
});

describe('gitArgs', () => {
  it('anchors every git call at the project root, so a subdirectory still drives the repo', () => {
    expect(gitArgs('/repo', ['checkout', '-b', 'x'])).toEqual([
      'git',
      '-C',
      '/repo',
      'checkout',
      '-b',
      'x',
    ]);
  });
});

describe('assertGitRepo', () => {
  it('passes when the root is inside a work tree', () => {
    expect(() => assertGitRepo('/repo', () => 'true')).not.toThrow();
  });

  it("names the directory and the fix instead of leaking git's bare exit 128", () => {
    const boom = () => {
      throw new Error('fatal: not a git repository (or any of the parent directories): .git');
    };
    expect(() => assertGitRepo('/workspace', boom)).toThrow(/\/workspace is not a git repository/);
    expect(() => assertGitRepo('/workspace', boom)).toThrow(/Run kodi from inside the git repo/);
  });
});

describe('branchExists', () => {
  it('is true when the read succeeds', () => {
    expect(branchExists('slice/task-0001', () => '')).toBe(true);
  });

  it('is false when the read throws (no such branch, or not a repo)', () => {
    expect(
      branchExists('slice/task-0001', () => {
        throw new Error('not found');
      }),
    ).toBe(false);
  });

  it('anchors the lookup at the root when one is given', () => {
    const read = vi.fn(() => '');
    branchExists('slice/task-0001', read, '/repo');
    expect(read).toHaveBeenCalledWith([
      'git',
      '-C',
      '/repo',
      'rev-parse',
      '--verify',
      '--quiet',
      'refs/heads/slice/task-0001',
    ]);
  });
});

describe('remoteBranchExists', () => {
  it('is true when ls-remote returns a ref', () => {
    expect(
      remoteBranchExists('slice/task-0002', '/repo', () => 'abc123\trefs/heads/slice/task-0002\n'),
    ).toBe(true);
  });

  it('is false when ls-remote returns nothing', () => {
    expect(remoteBranchExists('slice/task-0002', '/repo', () => '\n')).toBe(false);
  });

  it('is undefined — never false — when the remote cannot be interrogated', () => {
    expect(
      remoteBranchExists('slice/task-0002', '/repo', () => {
        throw new Error('could not read from remote repository');
      }),
    ).toBeUndefined();
  });
});

describe('startSliceGit', () => {
  it('refuses before previewing anything when the root is not a repository', () => {
    const mutate = vi.fn();
    expect(() =>
      startSliceGit(
        'TASK-0003',
        { worktree: false, worktreesDir: '.claude/worktrees', root: '/workspace', dryRun: true },
        deps({
          exists: () => false,
          mutate,
          read: () => {
            throw new Error('fatal: not a git repository');
          },
        }),
      ),
    ).toThrow(/not a git repository/);
    // The dry run must PREDICT the real run — nothing is previewed either.
    expect(mutate).not.toHaveBeenCalled();
  });

  it('checks out a new branch when it does not exist yet', () => {
    const mutate = vi.fn();
    const result = startSliceGit(
      'TASK-0003',
      { worktree: false, worktreesDir: '.claude/worktrees', root: '/repo', dryRun: false },
      deps({ exists: () => false, mutate }),
    );

    expect(result).toEqual({ branch: 'slice/task-0003', pushed: false });
    expect(mutate).toHaveBeenCalledWith(
      ['git', '-C', '/repo', 'checkout', '-b', 'slice/task-0003'],
      false,
    );
  });

  it('reuses (checks out) an existing branch instead of failing on -b', () => {
    const mutate = vi.fn();
    startSliceGit(
      'TASK-0003',
      { worktree: false, worktreesDir: '.claude/worktrees', root: '/repo', dryRun: false },
      deps({ exists: () => true, mutate }),
    );

    expect(mutate).toHaveBeenCalledWith(
      ['git', '-C', '/repo', 'checkout', 'slice/task-0003'],
      false,
    );
  });

  it('bases a new branch on sourceBranch when configured', () => {
    const mutate = vi.fn();
    startSliceGit(
      'TASK-0003',
      {
        worktree: false,
        worktreesDir: '.claude/worktrees',
        root: '/repo',
        dryRun: false,
        sourceBranch: 'develop',
      },
      deps({ exists: () => false, mutate }),
    );

    expect(mutate).toHaveBeenCalledWith(
      ['git', '-C', '/repo', 'checkout', '-b', 'slice/task-0003', 'develop'],
      false,
    );
  });

  it('ignores sourceBranch when the branch already exists (reuse keeps its own base)', () => {
    const mutate = vi.fn();
    startSliceGit(
      'TASK-0003',
      {
        worktree: false,
        worktreesDir: '.claude/worktrees',
        root: '/repo',
        dryRun: false,
        sourceBranch: 'develop',
      },
      deps({ exists: () => true, mutate }),
    );

    expect(mutate).toHaveBeenCalledWith(
      ['git', '-C', '/repo', 'checkout', 'slice/task-0003'],
      false,
    );
  });

  it('previews only (no mutation semantics change) on a dry-run', () => {
    const mutate = vi.fn();
    startSliceGit(
      'TASK-0003',
      { worktree: false, worktreesDir: '.claude/worktrees', root: '/repo', dryRun: true },
      deps({ exists: () => false, mutate }),
    );

    expect(mutate).toHaveBeenCalledWith(
      ['git', '-C', '/repo', 'checkout', '-b', 'slice/task-0003'],
      true,
    );
  });

  it('does not push by default — the branch stays local until asked', () => {
    const mutate = vi.fn();
    const result = startSliceGit(
      'TASK-0003',
      { worktree: false, worktreesDir: '.claude/worktrees', root: '/repo', dryRun: false },
      deps({ exists: () => false, mutate }),
    );

    expect(result.pushed).toBe(false);
    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it('publishes the branch with upstream tracking on --push', () => {
    const mutate = vi.fn();
    const result = startSliceGit(
      'TASK-0003',
      {
        worktree: false,
        worktreesDir: '.claude/worktrees',
        root: '/repo',
        dryRun: false,
        push: true,
      },
      deps({ exists: () => false, mutate }),
    );

    expect(result.pushed).toBe(true);
    expect(mutate).toHaveBeenLastCalledWith(
      ['git', '-C', '/repo', 'push', '-u', 'origin', 'slice/task-0003'],
      false,
    );
  });

  it('pushes to a custom remote, and honours dry-run like any other mutation', () => {
    const mutate = vi.fn();
    startSliceGit(
      'TASK-0003',
      {
        worktree: false,
        worktreesDir: '.claude/worktrees',
        root: '/repo',
        dryRun: true,
        push: true,
        remote: 'upstream',
      },
      deps({ exists: () => false, mutate }),
    );

    expect(mutate).toHaveBeenLastCalledWith(
      ['git', '-C', '/repo', 'push', '-u', 'upstream', 'slice/task-0003'],
      true,
    );
  });

  it('pushes a reused worktree branch too, even though nothing was created', () => {
    const mutate = vi.fn();
    const result = startSliceGit(
      'TASK-0003',
      {
        worktree: true,
        worktreesDir: '.claude/worktrees',
        root: '/repo',
        dryRun: false,
        push: true,
      },
      deps({ exists: () => true, mutate, pathExists: () => true }),
    );

    expect(result.pushed).toBe(true);
    expect(mutate).toHaveBeenCalledWith(
      ['git', '-C', '/repo', 'push', '-u', 'origin', 'slice/task-0003'],
      false,
    );
  });

  it('creates a worktree at <root>/<worktreesDir>/<branch> when it does not exist', () => {
    const mutate = vi.fn();
    const result = startSliceGit(
      'TASK-0003',
      { worktree: true, worktreesDir: '.claude/worktrees', root: '/repo', dryRun: false },
      deps({ exists: () => false, mutate, pathExists: () => false }),
    );

    const expectedPath = '/repo/.claude/worktrees/slice-task-0003';
    expect(result).toEqual({
      branch: 'slice/task-0003',
      worktreePath: expectedPath,
      pushed: false,
    });
    expect(mutate).toHaveBeenCalledWith(
      ['git', '-C', '/repo', 'worktree', 'add', expectedPath, '-b', 'slice/task-0003'],
      false,
    );
  });

  it('bases a new worktree branch on sourceBranch when configured', () => {
    const mutate = vi.fn();
    const expectedPath = '/repo/.claude/worktrees/slice-task-0003';
    startSliceGit(
      'TASK-0003',
      {
        worktree: true,
        worktreesDir: '.claude/worktrees',
        root: '/repo',
        dryRun: false,
        sourceBranch: 'develop',
      },
      deps({ exists: () => false, mutate, pathExists: () => false }),
    );

    expect(mutate).toHaveBeenCalledWith(
      ['git', '-C', '/repo', 'worktree', 'add', expectedPath, '-b', 'slice/task-0003', 'develop'],
      false,
    );
  });

  it('flattens the branch slash in the worktree dir name, so every slice does not nest under one shared "slice" folder', () => {
    const mutate = vi.fn();
    const result = startSliceGit(
      'TASK-0003',
      { worktree: true, worktreesDir: '.claude/worktrees', root: '/repo', dryRun: false },
      deps({ exists: () => false, mutate, pathExists: () => false }),
    );

    expect(result.worktreePath).toBe('/repo/.claude/worktrees/slice-task-0003');
    expect(result.branch).toBe('slice/task-0003'); // the branch itself stays namespaced
  });

  it('adds a worktree from an existing branch without -b', () => {
    const mutate = vi.fn();
    startSliceGit(
      'TASK-0003',
      { worktree: true, worktreesDir: '.claude/worktrees', root: '/repo', dryRun: false },
      deps({ exists: () => true, mutate, pathExists: () => false }),
    );

    const expectedPath = '/repo/.claude/worktrees/slice-task-0003';
    expect(mutate).toHaveBeenCalledWith(
      ['git', '-C', '/repo', 'worktree', 'add', expectedPath, 'slice/task-0003'],
      false,
    );
  });

  it('is idempotent — skips entirely when the worktree path already exists', () => {
    const mutate = vi.fn();
    const result = startSliceGit(
      'TASK-0003',
      { worktree: true, worktreesDir: '.claude/worktrees', root: '/repo', dryRun: false },
      deps({ exists: () => false, mutate, pathExists: () => true }),
    );

    expect(mutate).not.toHaveBeenCalled();
    expect(result).toEqual({
      branch: 'slice/task-0003',
      worktreePath: '/repo/.claude/worktrees/slice-task-0003',
      pushed: false,
    });
  });

  it('respects a custom worktreesDir', () => {
    const mutate = vi.fn();
    const result = startSliceGit(
      'TASK-0003',
      { worktree: true, worktreesDir: 'tmp/wt', root: '/repo', dryRun: false },
      deps({ exists: () => false, mutate, pathExists: () => false }),
    );

    expect(result.worktreePath).toBe('/repo/tmp/wt/slice-task-0003');
  });
});
