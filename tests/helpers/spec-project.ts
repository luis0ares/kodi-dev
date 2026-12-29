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
import {
  createDocument,
  setStatus,
  supersede,
  type HumanProof,
  type NewDocument,
} from '../../src/spec/lifecycle.js';
import { fixArtifact } from '../../src/spec/lint.js';
import { renderArtifact, type ArtifactDocument } from '../../src/templates/render.js';
import { sample } from './sample.js';

export const AUTHOR = 'Ada Lovelace <ada@example.com>';
export const HUMAN: HumanProof = { human: true, env: { KODI_HUMAN: '1' } };
export const AGENT: HumanProof = { human: false, env: {} };

/** A temporary kodi 2 project, with helpers that drive `kodi spec` through its library. */
export function specProject(provider: 'local' | 'azure' = 'local') {
  const dir = mkdtempSync(join(tmpdir(), 'kodi-spec-'));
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

  /** Fill a document and take it all the way to `approved`. */
  const approve = (id: string, sections?: Record<string, unknown>): void => {
    fill(id, sections);
    const a = get(id);
    if (a.kind !== 'hld') setStatus(index(), a, 'review', AGENT);
    setStatus(index(), get(id), 'approved', HUMAN);
  };

  /**
   * Deprecate an approved PRD, FDD or ADR the only way it can be: create a replacement
   * of the same kind and type, from the same origins, name it, and approve it. Returns
   * the replacement's ID.
   */
  const deprecate = (id: string): string => {
    const old = get(id);
    const by = create({
      kind: old.kind as NewDocument['kind'],
      type: String(old.frontMatter.type),
      name: `Replaces ${id}`,
      from: old.frontMatter.derived_from as string[],
    });
    supersede(index(), get(id), get(by));
    approve(by);
    return by;
  };

  /** An approved HLD; returns its ID. */
  const approvedHld = (name = 'Notifications'): string => {
    const id = create({ kind: 'hld', type: 'feature', name });
    approve(id);
    return id;
  };

  const read = (id: string): string => readFileSync(get(id).path, 'utf-8');
  const write = (id: string, text: string): void => writeFileSync(get(id).path, text);

  return { dir, root, index, get, create, fill, approve, deprecate, approvedHld, read, write };
}
