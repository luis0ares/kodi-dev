import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  defOf,
  loadIndex,
  mustGet,
  type SpecArtifact,
  type SpecIndex,
} from '../../src/spec/artifacts.js';
import type { ApprovalAction } from '../../src/approval.js';
import {
  amend,
  createDocument,
  deprecate as deprecateDocument,
  setStatus,
  supersede,
  type NewDocument,
} from '../../src/spec/lifecycle.js';
import { fixArtifact } from '../../src/spec/lint.js';
import { renderArtifact, type ArtifactDocument } from '../../src/templates/render.js';
import { grantApproval } from './approval-project.js';
import { sample } from './sample.js';

export const AUTHOR = 'Ada Lovelace <ada@example.com>';
export const APPROVER_NAME = 'Grace Hopper';
export const APPROVER_EMAIL = 'grace@example.com';
export const APPROVER = `${APPROVER_NAME} <${APPROVER_EMAIL}>`;

/** A fresh git repository at `dir` whose identity is {@link APPROVER}. */
export function initRepo(dir: string): void {
  const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', APPROVER_NAME);
  git('config', 'user.email', APPROVER_EMAIL);
}

/** The approval action of a human-only move to `to`. */
export const actionFor = (to: string): ApprovalAction => (to === 'approved' ? 'approve' : 'reopen');

/**
 * A temporary kodi 2 project inside its own git repository, with helpers that drive
 * `kodi spec` through its library. The human's answers are approval tokens planted
 * in the repository's store.
 */
export function specProject(provider: 'local' | 'azure' = 'local') {
  const dir = mkdtempSync(join(tmpdir(), 'kodi-spec-'));
  initRepo(dir);
  mkdirSync(join(dir, '.claude'));
  writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), `provider: ${provider}\n`);
  const root = join(dir, 'docs', 'hld');
  const index = (): SpecIndex => loadIndex(root);
  const get = (id: string): SpecArtifact => mustGet(index(), id);

  /** Create a document; returns its ID. */
  const create = (input: Omit<NewDocument, 'author'>): string =>
    createDocument(index(), { ...input, author: AUTHOR }).id;

  /**
   * Fill a scaffolded document so it is complete: one row per table, every cell
   * written, no open question. `sections` overrides what the sample wrote.
   */
  const fill = (id: string, sections: Record<string, unknown> = {}): void => {
    const a = get(id);
    const def = defOf(a, 'local')!;
    const doc = sample(def.schema('complete')) as ArtifactDocument;
    const body: ArtifactDocument = {
      frontMatter: a.frontMatter,
      skeleton: doc.skeleton,
      sections: {
        ...doc.sections,
        // A planned row: the sample's own row would name an artifact that does not exist.
        ...(a.kind === 'hld'
          ? { derivedArtifacts: [{ artifact: 'prd', type: 'feature', name: 'Planned' }] }
          : {}),
        ...sections,
      },
    };
    writeFileSync(a.path, renderArtifact(body, def, def.frontMatterFields));
    fixArtifact(index(), get(id));
  };

  /** Plant the token of the human's approving answer for `id` and `action`. */
  const grant = (id: string, action: ApprovalAction, now?: Date): string =>
    grantApproval(dir, get(id).id, action, now);

  /** A human-only move, as the session runs it once the human approved: token, then move. */
  const human = (id: string, to: string): SpecArtifact => {
    grant(id, actionFor(to));
    return setStatus(index(), get(id), to);
  };

  /** Fill a document and take it all the way to `approved`. */
  const approve = (id: string, sections?: Record<string, unknown>): void => {
    fill(id, sections);
    const a = get(id);
    if (a.kind !== 'hld') setStatus(index(), a, 'review');
    human(id, 'approved');
  };

  /** A draft of the same kind, type and origins as `id`; returns its ID. */
  const sibling = (id: string, name: string): string => {
    const a = get(id);
    return create({
      kind: a.kind as NewDocument['kind'],
      type: String(a.frontMatter.type),
      name,
      from: a.frontMatter.derived_from as string[],
    });
  };

  /** Replace a document in force with a new one, named and approved. Returns the new ID. */
  const replace = (id: string): string => {
    const by = sibling(id, `Replaces ${id}`);
    supersede(index(), get(id), get(by));
    approve(by);
    return by;
  };

  /** Correct a document in force with a new one, named and approved. Returns the new ID. */
  const correct = (id: string): string => {
    const by = sibling(id, `Corrects ${id}`);
    amend(index(), get(id), get(by));
    approve(by);
    return by;
  };

  /** Deprecate a document in force, as the session does once the human approved the reason. */
  const deprecate = (id: string, reason = 'The feature was dropped') => {
    grantApproval(dir, id, 'deprecate', new Date(), reason);
    return deprecateDocument(index(), get(id), reason);
  };

  /** An approved HLD; returns its ID. */
  const approvedHld = (name = 'Notifications'): string => {
    const id = create({ kind: 'hld', type: 'feature', name });
    approve(id);
    return id;
  };

  const read = (id: string): string => readFileSync(get(id).path, 'utf-8');
  const write = (id: string, text: string): void => writeFileSync(get(id).path, text);

  return {
    dir,
    root,
    index,
    get,
    create,
    fill,
    grant,
    human,
    approve,
    sibling,
    replace,
    correct,
    deprecate,
    approvedHld,
    read,
    write,
  };
}
