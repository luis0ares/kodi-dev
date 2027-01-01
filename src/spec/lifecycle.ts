import { join, relative } from 'node:path';
import {
  approverFields,
  checkApproval,
  consumeApproval,
  stepReach,
  type ApprovalAction,
  type StoreDeps,
} from '../approval.js';
import { findProjectRoot } from '../config.js';
import { DeprecatedReason, Slug } from '../templates/artifact.js';
import { templateDef, typesOf } from '../templates/registry.js';
import { scaffold } from '../templates/scaffold.js';
import {
  defOf,
  idOf,
  inForce,
  listOf,
  loadIndex,
  markWritten,
  mustGet,
  nameOf,
  parseOf,
  REPLACEABLE,
  statusOf,
  typeOf,
  withFrontMatter,
  writeFrontMatter,
  type DocumentKind,
  type SpecArtifact,
  type SpecIndex,
} from './artifacts.js';
import { chainOf, derivedFrom, rootHldOf, syncDerivedTable } from './chain.js';
import { formatCreated } from './dates.js';
import { GroupWriteError, writeFileAtomic, writeFilesTogether, type GroupDeps } from './files.js';
import {
  correctedBy,
  correctionsOf,
  finalReplacement,
  holds,
  isWaiting,
  namedReplacedBy,
  reachOf,
  type Reach,
} from './links.js';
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
 * at its root approved; an FDD also needs every PRD it derives from in force.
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
    if (kind === 'fdd' && !inForce(source)) {
      blocking.push(
        `${source.id} is ${statusOf(source) || 'not approved'}; an FDD needs its PRD in force ` +
          '(approved or amended)',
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

/** The refusal of a move `set-status` does not make, with what does when something does. */
function noSuchMove(a: SpecArtifact, to: string, allowed: string[]): Refused {
  const from = statusOf(a);
  const final = from === 'superseded' || from === 'deprecated';
  if (REPLACEABLE.includes(a.kind) && !final) {
    if (to === 'superseded') {
      return new Refused(
        `${a.id} becomes superseded when its replacement is approved. Name it: ` +
          `kodi spec supersede ${a.id} --by <ID of the replacement>`,
      );
    }
    if (to === 'amended') {
      return new Refused(
        `${a.id} becomes amended when its correction is approved. Name it: ` +
          `kodi spec amend ${a.id} --by <ID of the correction>`,
      );
    }
    if (to === 'deprecated') {
      return new Refused(
        `${a.id} is deprecated with: kodi spec deprecate ${a.id} --reason "<why>"`,
      );
    }
  }
  const head = `${a.id} is ${from || '(no status)'} and cannot move to "${to}". `;
  if (allowed.length) {
    return new Refused(`${head}From ${from} it can move to: ${allowed.join(', ')}.`);
  }
  if (REPLACEABLE.includes(a.kind) && inForce(a)) {
    return new Refused(
      `${head}A document in force is replaced (kodi spec supersede), corrected ` +
        '(kodi spec amend) or deprecated (kodi spec deprecate).',
    );
  }
  return new Refused(`${head}${from} is final.`);
}

/** What a status change reads and writes besides the documents. */
export interface LifecycleDeps extends StoreDeps, GroupDeps {}

/** One document of a step, with the front matter the step gives it. */
interface Change {
  artifact: SpecArtifact;
  next: Record<string, unknown>;
}

/** A front matter with one optional field set, or left out when it holds nothing. */
function withField(
  frontMatter: Record<string, unknown>,
  field: string,
  value: string | string[] | undefined,
): Record<string, unknown> {
  const next = { ...frontMatter };
  if (value?.length) next[field] = value;
  else delete next[field];
  return next;
}

/**
 * Write every change of one step, in the order given, all or none: the document the
 * command names comes last, so running the command again completes a step that was
 * interrupted. A document that already has what the step gives it is not rewritten.
 */
function writeTogether(
  index: SpecIndex,
  named: SpecArtifact,
  changes: Change[],
  deps: GroupDeps,
): void {
  const files = changes.map(({ artifact, next }) => {
    const def = defOf(artifact, index.provider);
    if (!def) throw new Refused(`${artifact.id} has no valid type; fix its front matter first`);
    return { artifact, next, content: withFrontMatter(artifact, def, next) };
  });
  const changed = files.filter((f) => f.content !== f.artifact.text);
  try {
    writeFilesTogether(
      changed.map((f) => ({ path: f.artifact.path, content: f.content })),
      deps,
    );
  } catch (e) {
    if (!(e instanceof GroupWriteError)) throw e;
    const project = findProjectRoot(index.root);
    const shown = (path: string) => relative(project, path);
    throw new Refused(
      e.unrestored.length
        ? `could not restore ${e.unrestored.map(shown).join(', ')}: check them with git diff, ` +
            'then run this command again.'
        : `${named.id} was not changed: could not write ${shown(e.path)} (${e.reason}). ` +
            'Every document was left as it was; run this command again.',
    );
  }
  for (const f of files) markWritten(f.artifact, f.content, f.next);
}

/**
 * Move a document to another status. The move must be one its kind allows, and the
 * document must be clean for the status it is moving to. Approval also needs what
 * binds the document in force, and supersedes what it replaces and amends what it
 * corrects in the same write. A move that is the human's (approving, and reopening an
 * HLD) needs the approval token of the human's answer: it is checked first, the approver
 * is recorded with the move, and the token is consumed once the move is written.
 * Reopening an HLD removes its approver.
 */
export function setStatus(
  index: SpecIndex,
  a: SpecArtifact,
  to: string,
  deps: LifecycleDeps = {},
): SpecArtifact {
  assertDocument(a);
  const from = statusOf(a);
  const moves = TRANSITIONS[a.kind].filter((t) => t.from === from);
  const move = moves.find((t) => t.to === to);
  if (!move) {
    throw noSuchMove(
      a,
      to,
      moves.map((t) => t.to),
    );
  }
  const action: ApprovalAction | undefined = move.human
    ? to === 'approved'
      ? 'approve'
      : 'reopen'
    : undefined;
  if (action) {
    const check = checkApproval(index.root, a.id, action, deps, stepReach(index, a, action));
    if (!check.ok) throw new Refused(check.message);
  }

  if (to === 'review' || to === 'approved') {
    const errors = errorsOf(lintArtifact(index, a, { as: to }));
    if (errors.length) {
      throw new Refused(`${a.id} cannot move to ${to}:\n${renderFindings(errors)}`);
    }
  }
  if (action !== 'approve') {
    const next: Record<string, unknown> = { ...a.stored, status: to };
    delete next.approved_by;
    delete next.approved_at;
    writeTogether(index, a, [{ artifact: a, next }], deps);
  } else {
    const needed = [
      ...listOf(a, 'related_adrs'),
      ...(a.kind === 'fdd' ? listOf(a, 'derived_from') : []),
    ];
    const pending = needed.map((id) => mustGet(index, id)).filter((x) => !inForce(x));
    if (pending.length) {
      throw new Refused(
        `${a.id} cannot be approved before ${pending
          .map((x) => `${x.id} (${statusOf(x)})`)
          .join(', ')}`,
      );
    }
    const reach = reachOf(index, a);
    assertCanApprove(index, a, reach);
    const approver = approverFields(index.root, a.id, deps);
    if (!approver.ok) throw new Refused(approver.message);
    writeTogether(index, a, approvalChanges(index, a, reach, { ...approver.fields }), deps);
  }
  if (action) consumeApproval(index.root, a.id, action, deps);
  return a;
}

/**
 * Refuse a step that takes `leaving` out of force while one of them has a correction
 * waiting for approval, or a replacement waiting other than `by`.
 */
function assertNothingWaits(index: SpecIndex, leaving: SpecArtifact[], by?: SpecArtifact): void {
  for (const x of leaving) {
    const correction = listOf(x, 'amended_by')
      .map((id) => index.get(id))
      .find((c) => c && isWaiting(c));
    if (correction) {
      throw new Refused(
        `${x.id} cannot leave force while ${correction.id} waits to correct it: approve it, ` +
          `or run kodi spec amend ${x.id} --by ${correction.id} --cancel`,
      );
    }
    const replacement = index.get(idOf(x, 'superseded_by') ?? '');
    if (replacement && replacement.id !== by?.id && isWaiting(replacement)) {
      throw new Refused(
        `${x.id} cannot leave force while ${replacement.id} waits to replace it: approve it, ` +
          `or run kodi spec supersede ${x.id} --cancel`,
      );
    }
  }
}

/** Refuse a replacement that would correct two documents once it takes its place. */
function assertOneTarget(by: SpecArtifact, old: SpecArtifact, targets: SpecArtifact[]): void {
  if (targets.length < 2) return;
  throw new Refused(
    `${by.id} cannot replace ${old.id}: it would correct both ` +
      targets.map((t) => t.id).join(' and '),
  );
}

/** What an approval needs of the documents it replaces, corrects and takes along. */
function assertCanApprove(index: SpecIndex, a: SpecArtifact, reach: Reach): void {
  const { replaces, corrects, takesAlong } = reach;
  assertNothingWaits(index, [...replaces, ...takesAlong], a);
  if (replaces.length) assertOneTarget(a, replaces[replaces.length - 1], corrects);
  const target = idOf(a, 'amends');
  if (target && !corrects.some((c) => c.id === target)) {
    const found = index.get(target);
    throw new Refused(
      `${target} is ${found ? statusOf(found) : 'not there'}; only a document in force ` +
        '(approved or amended) is corrected',
    );
  }
}

/** The front matter an approval gives each document it changes, the approved one last. */
function approvalChanges(
  index: SpecIndex,
  a: SpecArtifact,
  { replaces, corrects, takesAlong }: Reach,
  approver: Record<string, unknown>,
): Change[] {
  const target = corrects[0];
  const isReplaced = (id: string) => replaces.some((x) => x.id === id);
  const supersede = (x: SpecArtifact): Change => {
    const next = { ...x.frontMatter, status: 'superseded', superseded_by: a.id };
    const leavesPlace =
      holds(replaces, x) && target !== undefined && idOf(x, 'amends') === target.id;
    return { artifact: x, next: leavesPlace ? withField(next, 'amends', undefined) : next };
  };
  const changes = [
    ...takesAlong.filter((x) => !holds(replaces, x)).map(supersede),
    ...replaces.map(supersede),
  ];
  if (target) {
    // The approved document takes the place of the corrections it replaces.
    const corrections = [
      ...listOf(target, 'amended_by').map((id) => (isReplaced(id) ? a.id : id)),
      a.id,
    ];
    changes.push({
      artifact: target,
      next: withField({ ...target.frontMatter, status: 'amended' }, 'amended_by', [
        ...new Set(corrections),
      ]),
    });
  }
  const superseded = new Set(
    [...namedReplacedBy(index, a), ...replaces, ...takesAlong].map((x) => x.id),
  );
  let own: Record<string, unknown> = { ...a.frontMatter, status: 'approved', ...approver };
  if (REPLACEABLE.includes(a.kind)) {
    own = withField(own, 'supersedes', [...superseded].sort());
    own = withField(own, 'amends', target?.id);
  }
  return [...changes, { artifact: a, next: own }];
}

export interface LinkChange {
  from?: string[];
  adrs?: string[];
  remove?: boolean;
}

/** Add IDs to `derived_from` or `related_adrs`, or take them out. */
export function changeLinks(index: SpecIndex, a: SpecArtifact, change: LinkChange): SpecArtifact {
  if (a.kind === 'adr' && inForce(a)) {
    throw new Refused(
      `${a.id} is ${statusOf(a)}: an ADR in force is not edited, only replaced or corrected`,
    );
  }
  const def = defOf(a, index.provider);
  if (!def) throw new Refused(`${a.id} has no valid type; fix its front matter first`);
  const next = { ...a.stored };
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

/** The words of a refusal, per way of changing a document in force. */
const NAMING = {
  supersede: {
    done: 'superseded',
    by: 'is replaced by',
    self: 'supersede',
    named: 'a replacement is named',
  },
  amend: {
    done: 'corrected',
    by: 'is corrected by',
    self: 'correct',
    named: 'a correction is named',
  },
} as const;

/** What both a replacement and a correction need of the two documents. */
function assertNaming(how: keyof typeof NAMING, old: SpecArtifact, by: SpecArtifact): void {
  const words = NAMING[how];
  if (!REPLACEABLE.includes(old.kind)) {
    throw new Refused(`${old.id} cannot be ${words.done}: only a PRD, an FDD or an ADR can`);
  }
  if (by.kind !== old.kind) {
    throw new Refused(
      `${old.id} ${words.by} an artifact of its own kind; ${by.id} is not ${ID_PREFIX[old.kind]}`,
    );
  }
  if (old.id === by.id) throw new Refused(`${old.id} cannot ${words.self} itself`);
  if (!inForce(old)) {
    throw new Refused(
      `${old.id} is ${statusOf(old)}; only a document in force (approved or amended) is ` +
        words.done,
    );
  }
  if (!isWaiting(by)) {
    throw new Refused(
      `${by.id} is ${statusOf(by)}; ${words.named} before it is approved, so the human's ` +
        'answer covers it',
    );
  }
}

const without = (ids: string[], id: string) => ids.filter((x) => x !== id);

/**
 * Name the document that replaces a PRD, FDD or ADR in force, on both of them. The old
 * one keeps its status, and becomes superseded when the replacement is approved. A
 * replacement named earlier for it is withdrawn. Any caller may do it; it needs no human.
 */
export function supersede(
  index: SpecIndex,
  old: SpecArtifact,
  by: SpecArtifact,
  deps: GroupDeps = {},
): SpecArtifact {
  assertNaming('supersede', old, by);
  if (idOf(by, 'amends') === old.id) {
    throw new Refused(`${by.id} is named to correct ${old.id}; it cannot also replace it`);
  }
  const { replaces, takesAlong } = reachOf(index, by);
  const along = [...takesAlong, ...correctionsOf(index, old)];
  assertOneTarget(by, old, correctedBy(index, by, [...replaces, old], along));

  const earlier = index.get(idOf(old, 'superseded_by') ?? '');
  const changes: Change[] = [];
  if (earlier && earlier.id !== by.id) {
    changes.push({
      artifact: earlier,
      next: withField(
        earlier.frontMatter,
        'supersedes',
        without(listOf(earlier, 'supersedes'), old.id),
      ),
    });
  }
  changes.push(
    {
      artifact: by,
      next: withField(
        by.frontMatter,
        'supersedes',
        [...new Set([...listOf(by, 'supersedes'), old.id])].sort(),
      ),
    },
    { artifact: old, next: { ...old.frontMatter, superseded_by: by.id } },
  );
  writeTogether(index, old, changes, deps);
  return old;
}

/** Withdraw the replacement named for a document in force, on both; no status changes. */
export function cancelSupersede(
  index: SpecIndex,
  old: SpecArtifact,
  deps: GroupDeps = {},
): SpecArtifact {
  const named = idOf(old, 'superseded_by');
  const by = index.get(named ?? '');
  if (!inForce(old) || !named || (by && !isWaiting(by))) {
    throw new Refused(`${old.id} has no replacement waiting for approval`);
  }
  const changes: Change[] = [{ artifact: old, next: { ...old.frontMatter, superseded_by: null } }];
  if (by) {
    changes.unshift({
      artifact: by,
      next: withField(by.frontMatter, 'supersedes', without(listOf(by, 'supersedes'), old.id)),
    });
  }
  writeTogether(index, old, changes, deps);
  return old;
}

/**
 * Name a document that corrects a PRD, FDD or ADR in force, on both of them. The
 * corrected one keeps its status, and becomes amended when the correction is approved.
 * A correction has one target. Any caller may do it; it needs no human.
 */
export function amend(
  index: SpecIndex,
  corrected: SpecArtifact,
  by: SpecArtifact,
  deps: GroupDeps = {},
): SpecArtifact {
  assertNaming('amend', corrected, by);
  const current = idOf(by, 'amends');
  if (current && current !== corrected.id) {
    throw new Refused(
      `${by.id} already corrects ${current}; a correction has one target. Withdraw it first: ` +
        `kodi spec amend ${current} --by ${by.id} --cancel`,
    );
  }
  const { replaces, corrects } = reachOf(index, by);
  if (holds(replaces, corrected)) {
    throw new Refused(`${by.id} is named to replace ${corrected.id}; it cannot also correct it`);
  }
  if (replaces.length) {
    const targets = holds(corrects, corrected) ? corrects : [...corrects, corrected];
    assertOneTarget(by, replaces[replaces.length - 1], targets);
  }
  writeTogether(
    index,
    corrected,
    [
      { artifact: by, next: withField(by.frontMatter, 'amends', corrected.id) },
      {
        artifact: corrected,
        next: withField(corrected.frontMatter, 'amended_by', [
          ...new Set([...listOf(corrected, 'amended_by'), by.id]),
        ]),
      },
    ],
    deps,
  );
  return corrected;
}

/** Withdraw a correction that waits for approval, on both documents; no status changes. */
export function cancelAmend(
  index: SpecIndex,
  corrected: SpecArtifact,
  by: SpecArtifact,
  deps: GroupDeps = {},
): SpecArtifact {
  const named =
    idOf(by, 'amends') === corrected.id || listOf(corrected, 'amended_by').includes(by.id);
  if (!named || !isWaiting(by)) {
    throw new Refused(`${by.id} is not a correction of ${corrected.id} waiting for approval`);
  }
  const changes: Change[] = [
    {
      artifact: corrected,
      next: withField(
        corrected.frontMatter,
        'amended_by',
        without(listOf(corrected, 'amended_by'), by.id),
      ),
    },
  ];
  if (idOf(by, 'amends') === corrected.id) {
    changes.unshift({ artifact: by, next: withField(by.frontMatter, 'amends', undefined) });
  }
  writeTogether(index, corrected, changes, deps);
  return corrected;
}

export interface Deprecation {
  document: SpecArtifact;
  /** The corrections deprecated with it, for the same reason. */
  along: SpecArtifact[];
  /** The document it corrected, which no longer lists it. */
  corrected?: SpecArtifact;
  /** What derives from the documents deprecated and is still in force. */
  stillInForce: SpecArtifact[];
}

/**
 * Deprecate a PRD, FDD or ADR in force that stopped being true, with its corrections, or
 * record the reason of one deprecated without any. It needs the approval token of the
 * human's answer, bound to the same reason. What derives from it keeps its status.
 */
export function deprecate(
  index: SpecIndex,
  a: SpecArtifact,
  why: string,
  deps: LifecycleDeps = {},
): Deprecation {
  if (!REPLACEABLE.includes(a.kind)) {
    throw new Refused(`${a.id} cannot be deprecated: only a PRD, an FDD or an ADR can`);
  }
  const already = statusOf(a) === 'deprecated';
  const recorded = idOf(a, 'deprecated_reason');
  if (already && recorded) throw new Refused(`${a.id} is already deprecated: ${recorded}`);
  if (!already && !inForce(a)) {
    throw new Refused(`${a.id} is ${statusOf(a)}; only a document in force is deprecated`);
  }
  const reason = DeprecatedReason.safeParse(why);
  if (!reason.success) {
    throw new Refused(
      'deprecate needs --reason "<why it stopped being true>", one line of at most 300 characters',
    );
  }
  const check = checkApproval(index.root, a.id, 'deprecate', deps, {
    ...stepReach(index, a, 'deprecate'),
    reason: reason.data,
  });
  if (!check.ok) throw new Refused(check.message);

  if (already) {
    const next = { ...a.stored, deprecated_reason: reason.data };
    writeTogether(index, a, [{ artifact: a, next }], deps);
    consumeApproval(index.root, a.id, 'deprecate', deps);
    return { document: a, along: [], stillInForce: [] };
  }

  const along = reachOf(index, a).takesAlong;
  assertNothingWaits(index, [a, ...along]);
  const changes: Change[] = along.map((x) => ({
    artifact: x,
    next: {
      ...x.frontMatter,
      status: 'deprecated',
      deprecated_reason: idOf(x, 'deprecated_reason') ?? reason.data,
    },
  }));
  const target = index.get(idOf(a, 'amends') ?? '');
  const corrected = target && inForce(target) ? target : undefined;
  if (corrected) {
    const left = without(listOf(corrected, 'amended_by'), a.id);
    const amended = left.some((id) => {
      const c = index.get(id);
      return c !== undefined && inForce(c);
    });
    changes.push({
      artifact: corrected,
      next: withField(
        { ...corrected.frontMatter, status: amended ? 'amended' : 'approved' },
        'amended_by',
        left,
      ),
    });
  }
  const own = { ...a.frontMatter, status: 'deprecated', deprecated_reason: reason.data };
  changes.push({ artifact: a, next: corrected ? withField(own, 'amends', undefined) : own });
  writeTogether(index, a, changes, deps);
  consumeApproval(index.root, a.id, 'deprecate', deps);
  return {
    document: a,
    along,
    ...(corrected ? { corrected } : {}),
    stillInForce: derivedFrom(index, [a, ...along]).filter(inForce),
  };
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
  /** Why this artifact is not checked at all; absent when it is. */
  left_out?: string;
}

/**
 * Why a document that left force does not count for readiness, or why it still blocks:
 * a superseded one is left out once its last replacement is in force or deprecated.
 */
function outOfForce(
  index: SpecIndex,
  a: SpecArtifact,
): { leftOut: string } | { blocks: string } | undefined {
  if (statusOf(a) === 'deprecated') {
    return { leftOut: `deprecated: ${idOf(a, 'deprecated_reason') ?? 'no reason recorded'}` };
  }
  if (statusOf(a) !== 'superseded') return undefined;
  const by = idOf(a, 'superseded_by');
  const end = finalReplacement(index, a);
  if (!end) return { blocks: `superseded by ${by ?? 'nothing'}, whose replacements lead nowhere` };
  const ended = inForce(end) || statusOf(end) === 'deprecated';
  if (!ended) return { blocks: `superseded by ${end.id}, which is ${statusOf(end)}` };
  return {
    leftOut:
      `superseded by ${by}` +
      (end.id === by ? '' : `, then by ${end.id}`) +
      (inForce(end) ? '' : ', which is deprecated'),
  };
}

/**
 * Whether tickets can be created from an HLD: the HLD is approved, and everything that derives
 * from it, directly or through another artifact, is in force with no open question.
 * What was deprecated, or replaced by something now in force, is left out.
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
    const entry = {
      id: a.id,
      kind: a.kind,
      type: typeOf(a),
      status,
      open_questions: open,
      name: nameOf(a),
      path: a.path,
    };
    const out = a === hld ? undefined : outOfForce(index, a);
    if (out && 'leftOut' in out) return { ...entry, blocking: [], left_out: out.leftOut };
    const blocking: string[] = [];
    if (out) blocking.push(out.blocks);
    else if (a === hld ? status !== 'approved' : !inForce(a)) {
      blocking.push(`${status || 'no status'}, not approved`);
    }
    if (open > 0) blocking.push(`${open} open question${open === 1 ? '' : 's'}`);
    if (a.frontMatter.open_questions !== open) {
      blocking.push(`open_questions out of sync: run kodi spec lint ${a.id} --fix`);
    }
    return { ...entry, blocking };
  });
  return { ready: artifacts.every((a) => a.blocking.length === 0), artifacts };
}
