import { join } from 'node:path';
import {
  approverFields,
  checkApproval,
  consumeApproval,
  type ApprovalAction,
  type StoreDeps,
} from '../approval.js';
import { Slug } from '../templates/artifact.js';
import { templateDef, typesOf } from '../templates/registry.js';
import { scaffold } from '../templates/scaffold.js';
import {
  defOf,
  listOf,
  loadIndex,
  mustGet,
  nameOf,
  parseOf,
  statusOf,
  typeOf,
  writeFrontMatter,
  type DocumentKind,
  type SpecArtifact,
  type SpecIndex,
} from './artifacts.js';
import { chainOf, rootHldOf, syncDerivedTable } from './chain.js';
import { formatCreated } from './dates.js';
import { writeFileAtomic } from './files.js';
import { lintArtifact, LINK_KINDS, openQuestionCount, type Finding } from './lint.js';
import { artifactPathIn, formatId, hldFolderName, ID_PREFIX, nextNumber } from './store.js';

/** A step the CLI refuses, with what stands in its way. */
export class Refused extends Error {}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

export { formatCreated };

export interface NewDocument {
  kind: DocumentKind;
  type: string;
  name: string;
  slug?: string;
  /** `--from`: the artifacts this one derives from. */
  from?: string[];
  /** `--adr`: the ADRs that bind it. */
  adrs?: string[];
  /** ADR only: add the new ADR to `related_adrs` of each PRD or FDD in `from`. */
  linkBack?: boolean;
  author: string;
  created?: string;
}

const describeKinds = (kinds: readonly string[]) =>
  kinds.map((k) => ID_PREFIX[k as DocumentKind]).join(' or ');

/** The artifacts named by `refs`, each checked to be of a kind `field` accepts. */
function resolveLinks(
  index: SpecIndex,
  kind: SpecArtifact['kind'],
  field: string,
  refs: string[],
): SpecArtifact[] {
  const kinds = LINK_KINDS[kind][field];
  if (!kinds) {
    if (refs.length) throw new Refused(`${ID_PREFIX[kind]} has no ${field}`);
    return [];
  }
  return refs.map((ref) => {
    const target = mustGet(index, ref);
    if (!kinds.includes(target.kind)) {
      throw new Refused(
        `${target.id} is a ${ID_PREFIX[target.kind]}; ${field} of ${ID_PREFIX[kind]} takes ` +
          describeKinds(kinds),
      );
    }
    return target;
  });
}

/** The HLD whose folder holds `a`; an artifact outside any HLD folder cannot exist. */
function mustRootHld(index: SpecIndex, a: SpecArtifact): SpecArtifact {
  const hld = rootHldOf(index, a);
  if (!hld) throw new Refused(`${a.id} sits in a folder that has no HLD`);
  return hld;
}

/**
 * The creation gate of each kind. An HLD needs nothing. Everything else needs the HLD
 * at its root approved; an FDD also needs every PRD it derives from approved.
 */
function assertCanCreate(index: SpecIndex, kind: DocumentKind, from: SpecArtifact[]): void {
  if (kind === 'hld') return;
  if (!from.length) {
    throw new Refused(
      `${ID_PREFIX[kind]} needs --from: ${describeKinds(LINK_KINDS[kind].derived_from ?? [])}`,
    );
  }
  const blocking: string[] = [];
  for (const source of from) {
    const hld = mustRootHld(index, source);
    if (statusOf(hld) !== 'approved') {
      blocking.push(`${hld.id} is ${statusOf(hld) || 'not approved'}; the HLD must be approved`);
    }
    if (kind === 'fdd' && statusOf(source) !== 'approved') {
      blocking.push(
        `${source.id} is ${statusOf(source) || 'not approved'}; an FDD needs its PRD approved`,
      );
    }
  }
  if (blocking.length) {
    throw new Refused(
      `cannot create the ${ID_PREFIX[kind]}:\n` +
        [...new Set(blocking)].map((b) => `  - ${b}`).join('\n'),
    );
  }
}

/**
 * Create one HLD, PRD, FDD or ADR: check its gate, take the next number of its kind,
 * and write the file from the template of its type, in `draft`, with the front
 * matter filled. An HLD gets its own folder; the rest go into the folder of the HLD
 * the first `from` belongs to. Returns the new artifact, read back from disk.
 */
export function createDocument(index: SpecIndex, input: NewDocument): SpecArtifact {
  const { kind } = input;
  if (!typesOf(kind).includes(input.type)) {
    throw new Refused(
      `${ID_PREFIX[kind]} has no type "${input.type}": use one of ${typesOf(kind).join(', ')}`,
    );
  }
  const name = input.name.trim();
  if (name.length < 3) throw new Refused('--name needs at least 3 characters');
  const slug = input.slug ?? slugify(name);
  if (!Slug.safeParse(slug).success || !slug) {
    throw new Refused(`slug "${slug}" must be kebab-case, at most 60 characters: pass --slug`);
  }

  const from = resolveLinks(index, kind, 'derived_from', input.from ?? []);
  const adrs = resolveLinks(index, kind, 'related_adrs', input.adrs ?? []);
  if (input.linkBack && kind !== 'adr') throw new Refused('--link-back is for an ADR');
  assertCanCreate(index, kind, from);

  const number = nextNumber(index.root, kind);
  const id = formatId(kind, number);
  const folder =
    kind === 'hld'
      ? join(index.root, hldFolderName(number, slug))
      : mustRootHld(index, from[0]).hldFolder;
  const def = templateDef(kind, input.type);
  const frontMatter: Record<string, unknown> = {
    id,
    slug,
    name,
    artifact: kind,
    type: input.type,
    status: 'draft',
    author: input.author,
    created: input.created ?? formatCreated(),
    open_questions: 0,
    ...(kind === 'hld' ? {} : { derived_from: [...new Set(from.map((a) => a.id))] }),
    ...(kind === 'prd' || kind === 'fdd'
      ? { related_adrs: [...new Set(adrs.map((a) => a.id))] }
      : {}),
    ...(kind === 'hld' ? {} : { superseded_by: null }),
  };
  writeFileAtomic(artifactPathIn(folder, kind, number, slug), scaffold(def, frontMatter), {
    create: true,
  });

  let fresh = loadIndex(index.root);
  if (input.linkBack) {
    for (const source of from) {
      if (LINK_KINDS[source.kind].related_adrs) {
        changeLinks(fresh, mustGet(fresh, source.id), { adrs: [id] });
      }
    }
    fresh = loadIndex(index.root);
  }
  const created = mustGet(fresh, id);
  const hld = rootHldOf(fresh, created);
  if (hld && hld.id !== created.id) syncDerivedTable(fresh, hld);
  return created;
}

interface Transition {
  from: string;
  to: string;
  human: boolean;
}

/** The moves a document can make. An HLD has no `review`: the human approves it from draft. */
const TRANSITIONS: Record<DocumentKind, Transition[]> = {
  hld: [
    { from: 'draft', to: 'approved', human: true },
    { from: 'approved', to: 'draft', human: true },
  ],
  prd: documentTransitions(),
  fdd: documentTransitions(),
  adr: documentTransitions(),
};

function documentTransitions(): Transition[] {
  return [
    { from: 'draft', to: 'review', human: false },
    { from: 'review', to: 'draft', human: false },
    { from: 'review', to: 'approved', human: true },
    { from: 'approved', to: 'deprecated', human: false },
  ];
}

function assertDocument(a: SpecArtifact): asserts a is SpecArtifact & { kind: DocumentKind } {
  if (a.kind === 'ticket') {
    throw new Refused(`${a.id} is a ticket: its status changes through kodi tickets`);
  }
}

const errorsOf = (findings: Finding[]) => findings.filter((f) => f.severity === 'error');

/** The lint errors as the lines of a refusal. */
export function renderFindings(findings: Finding[]): string {
  return findings
    .map((f) => `  ${f.severity === 'error' ? '✗' : '!'} ${f.rule}  ${f.message}`)
    .join('\n');
}

/**
 * Move a document to another status. The move must be one its kind allows, and the
 * document must be clean for the status it is moving to. Approval also needs what
 * binds the document already approved. A move that is the human's (approving, and
 * reopening an HLD) needs the approval token of the human's answer: it is checked
 * first, the approver is recorded with the move, and the token is consumed once the
 * move is written. Reopening an HLD removes its approver.
 */
export function setStatus(
  index: SpecIndex,
  a: SpecArtifact,
  to: string,
  deps: StoreDeps = {},
): SpecArtifact {
  assertDocument(a);
  const from = statusOf(a);
  const moves = TRANSITIONS[a.kind];
  const move = moves.find((t) => t.from === from && t.to === to);
  if (!move) {
    const allowed = moves.filter((t) => t.from === from).map((t) => t.to);
    throw new Refused(
      `${a.id} is ${from || '(no status)'} and cannot move to "${to}". ` +
        (allowed.length
          ? `From ${from} it can move to: ${allowed.join(', ')}.`
          : `${from} is final.`),
    );
  }
  const action: ApprovalAction | undefined = move.human
    ? to === 'approved'
      ? 'approve'
      : 'reopen'
    : undefined;
  if (action) {
    const check = checkApproval(index.root, a.id, action, deps);
    if (!check.ok) throw new Refused(check.message);
  }
  if (to === 'deprecated') {
    throw new Refused(
      `${a.id} becomes deprecated when the artifact that replaces it is approved. Name it: ` +
        `kodi spec supersede ${a.id} --by <ID of the replacement>`,
    );
  }

  if (to === 'review' || to === 'approved') {
    const errors = errorsOf(lintArtifact(index, a, { as: to }));
    if (errors.length) {
      throw new Refused(`${a.id} cannot move to ${to}:\n${renderFindings(errors)}`);
    }
  }
  if (to === 'approved') {
    const needed = [
      ...listOf(a, 'related_adrs'),
      ...(a.kind === 'fdd' ? listOf(a, 'derived_from') : []),
    ];
    const pending = needed.filter((id) => statusOf(mustGet(index, id)) !== 'approved');
    if (pending.length) {
      throw new Refused(
        `${a.id} cannot be approved before ${pending
          .map((id) => `${id} (${statusOf(mustGet(index, id))})`)
          .join(', ')}`,
      );
    }
  }

  const next: Record<string, unknown> = { ...a.frontMatter, status: to };
  if (action === 'approve') {
    const approver = approverFields(index.root, a.id, deps);
    if (!approver.ok) throw new Refused(approver.message);
    Object.assign(next, approver.fields);
  } else {
    delete next.approved_by;
    delete next.approved_at;
  }
  const def = defOf(a, index.provider)!;
  writeFrontMatter(a, def, next);
  if (to === 'approved') deprecateReplaced(index, a);
  if (action) consumeApproval(index.root, a.id, action, deps);
  return a;
}

/**
 * Deprecate what `a` replaces, now that `a` is approved: every approved artifact whose
 * `superseded_by` names it. Returns the IDs it deprecated.
 */
function deprecateReplaced(index: SpecIndex, a: SpecArtifact): string[] {
  const replaced = index.all.filter(
    (x) => x.id !== a.id && x.frontMatter.superseded_by === a.id && statusOf(x) === 'approved',
  );
  for (const old of replaced) {
    writeFrontMatter(old, defOf(old, index.provider)!, {
      ...old.frontMatter,
      status: 'deprecated',
    });
  }
  return replaced.map((x) => x.id);
}

export interface LinkChange {
  from?: string[];
  adrs?: string[];
  remove?: boolean;
}

/** Add IDs to `derived_from` or `related_adrs`, or take them out. */
export function changeLinks(index: SpecIndex, a: SpecArtifact, change: LinkChange): SpecArtifact {
  if (a.kind === 'adr' && statusOf(a) === 'approved') {
    throw new Refused(`${a.id} is approved: an approved ADR is not edited, only replaced`);
  }
  const def = defOf(a, index.provider);
  if (!def) throw new Refused(`${a.id} has no valid type; fix its front matter first`);
  const next = { ...a.frontMatter };
  const apply = (field: string, refs: string[]) => {
    if (!refs.length) return;
    const ids = resolveLinks(index, a.kind, field, refs).map((t) => t.id);
    if (ids.includes(a.id)) throw new Refused(`${a.id} cannot reference itself`);
    const current = listOf(a, field);
    next[field] = change.remove
      ? current.filter((id) => !ids.includes(id))
      : [...new Set([...current, ...ids])];
  };
  apply('derived_from', change.from ?? []);
  apply('related_adrs', change.adrs ?? []);
  if (a.kind !== 'hld' && (next.derived_from as string[]).length === 0) {
    throw new Refused(`${a.id} must derive from at least one artifact`);
  }
  writeFrontMatter(a, def, next);
  const fresh = loadIndex(index.root);
  const hld = rootHldOf(fresh, mustGet(fresh, a.id));
  if (hld) syncDerivedTable(fresh, hld);
  return a;
}

/** The kinds whose artifacts are replaced, and so can be superseded. */
const REPLACEABLE: SpecArtifact['kind'][] = ['prd', 'fdd', 'adr'];

/**
 * Name the artifact that replaces an approved PRD, FDD or ADR. The old one records it in
 * `superseded_by` and stays approved; it becomes `deprecated` when the replacement is
 * approved, or at once if the replacement already is. Both are of the same kind. Any
 * caller may do it; it needs no human.
 */
export function supersede(
  index: SpecIndex,
  old: SpecArtifact,
  by: SpecArtifact,
): { old: SpecArtifact; deprecated: boolean } {
  if (!REPLACEABLE.includes(old.kind)) {
    throw new Refused(`${old.id} cannot be superseded: only a PRD, an FDD or an ADR can`);
  }
  if (by.kind !== old.kind) {
    throw new Refused(
      `${old.id} is replaced by an artifact of its own kind; ${by.id} is not ${ID_PREFIX[old.kind]}`,
    );
  }
  if (old.id === by.id) throw new Refused(`${old.id} cannot supersede itself`);
  if (statusOf(old) !== 'approved') {
    throw new Refused(`${old.id} is ${statusOf(old)}; only an approved artifact is superseded`);
  }
  if (statusOf(by) === 'deprecated') {
    throw new Refused(`${by.id} is deprecated; it cannot replace anything`);
  }
  const def = defOf(old, index.provider)!;
  const deprecated = statusOf(by) === 'approved';
  writeFrontMatter(old, def, {
    ...old.frontMatter,
    ...(deprecated ? { status: 'deprecated' } : {}),
    superseded_by: by.id,
  });
  return { old, deprecated };
}

/** Withdraw the replacement named for an approved artifact; nothing else changes. */
export function cancelSupersede(index: SpecIndex, old: SpecArtifact): SpecArtifact {
  if (statusOf(old) !== 'approved' || !old.frontMatter.superseded_by) {
    throw new Refused(`${old.id} has no replacement waiting for approval`);
  }
  const def = defOf(old, index.provider)!;
  writeFrontMatter(old, def, { ...old.frontMatter, superseded_by: null });
  return old;
}

export interface ReadyEntry {
  id: string;
  kind: string;
  type: string;
  status: string;
  open_questions: number;
  name: string;
  path: string;
  /** Why this artifact stops tickets from being created; empty when it does not. */
  blocking: string[];
}

/**
 * Whether tickets can be created from an HLD: the HLD and everything that derives
 * from it, directly or through another artifact, is `approved` with no open
 * question. A `deprecated` artifact in the chain fails the check.
 */
export function readiness(
  index: SpecIndex,
  hld: SpecArtifact,
): { ready: boolean; artifacts: ReadyEntry[] } {
  if (hld.kind !== 'hld') throw new Refused(`${hld.id} is not an HLD`);
  const artifacts = [hld, ...chainOf(index, hld)].map((a): ReadyEntry => {
    const def = defOf(a, index.provider);
    const open = def ? openQuestionCount(parseOf(a, def)) : 0;
    const status = statusOf(a);
    const blocking: string[] = [];
    if (status === 'deprecated') {
      blocking.push('deprecated: something went wrong in this planning');
    } else if (status !== 'approved') blocking.push(`${status || 'no status'}, not approved`);
    if (open > 0) blocking.push(`${open} open question${open === 1 ? '' : 's'}`);
    if (a.frontMatter.open_questions !== open) {
      blocking.push(`open_questions out of sync: run kodi spec lint ${a.id} --fix`);
    }
    return {
      id: a.id,
      kind: a.kind,
      type: typeOf(a),
      status,
      open_questions: open,
      name: nameOf(a),
      path: a.path,
      blocking,
    };
  });
  return { ready: artifacts.every((a) => a.blocking.length === 0), artifacts };
}
