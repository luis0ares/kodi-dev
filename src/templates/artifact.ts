import { z } from 'zod';

export type Mode = 'draft' | 'complete';

/**
 * Building blocks. `draft` accepts a freshly scaffolded, partly filled document;
 * `complete` is what the document must satisfy once its status leaves draft.
 */
export const kit = (mode: Mode) => {
  const strict = mode === 'complete';
  /** A filled cell or bullet. */
  const Text = strict ? z.string().trim().min(1) : z.string();
  /** A table or bullet list that needs at least one entry when complete. */
  const rows = <T extends z.ZodTypeAny>(row: T) => (strict ? z.array(row).min(1) : z.array(row));
  /** A table or bullet list that may stay empty. */
  const list = <T extends z.ZodTypeAny>(row: T) => z.array(row);
  /** A cell with a fixed set of values; a draft may leave it empty. */
  const choice = <V extends readonly [string, ...string[]]>(values: V) =>
    strict ? z.enum(values) : z.union([z.enum(values), z.literal('')]);
  /** A yes/no cell; a draft may leave it unset. */
  const flag = strict ? z.boolean() : z.boolean().optional();
  /** "N/A" plus the reason, allowed in place of any section. */
  const NotApplicable = z.object({ notApplicable: z.string().trim().min(1) }).strict();
  const section = <T extends z.ZodTypeAny>(content: T) => z.union([NotApplicable, content]);
  /** One Skeleton line: the main point of a section in 10 words or fewer. */
  const SkeletonLine = strict
    ? z
        .string()
        .trim()
        .min(1)
        .refine((s) => s.split(/\s+/).length <= 10, 'at most 10 words')
    : z.string();
  /** Open questions block a document from leaving draft, so `complete` requires none. */
  const OpenQuestion = z.object({
    question: z.string().trim().min(1),
    owner: z.string(),
    due: z.string(),
  });
  const OpenQuestions = strict
    ? z.array(OpenQuestion).max(0, 'resolve every open question first')
    : z.array(OpenQuestion);
  return { Text, rows, list, choice, flag, section, SkeletonLine, OpenQuestions };
};

/** A reference to another artifact, e.g. artifactRef('HLD', 'PRD') accepts HLD-0001 and PRD-0012. */
export const artifactRef = (...prefixes: string[]) =>
  z
    .string()
    .regex(new RegExp(`^(?:${prefixes.join('|')})-\\d{4}$`), `must look like ${prefixes[0]}-0001`);
/** An ID that is local to one document, e.g. FR-01. */
export const localId = (prefix: string) =>
  z.string().regex(new RegExp(`^${prefix}-\\d{2,}$`), `must look like ${prefix}-01`);
export const Slug = z
  .string()
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug must be kebab-case');
export const Author = z
  .string()
  .regex(/^[^<>]+ <[^<>@\s]+@[^<>@\s]+>$/, 'must look like Full Name <email>');
export const Created = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2} \(UTC[+-]\d{2}:\d{2}\)$/,
    'must look like 2026-12-27 14:30 (UTC-03:00)',
  );
/** Who approved an artifact and when: written together on approval, absent before. */
export const Approver = {
  approved_by: Author.optional(),
  approved_at: Created.optional(),
};
/** The front-matter keys of {@link Approver}, in the order the file writes them. */
export const APPROVER_FIELDS = Object.keys(Approver);
export const DocumentStatus = z.enum([
  'draft',
  'review',
  'approved',
  'amended',
  'superseded',
  'deprecated',
]);
/** Whether a PRD, FDD or ADR in `status` is in force: followed, and citable. */
export const isInForce = (status: string): boolean => status === 'approved' || status === 'amended';

/** Why a document stopped being true: one line of at most 300 characters. */
export const DeprecatedReason = z
  .string()
  .trim()
  .min(1)
  .max(300, 'at most 300 characters')
  .regex(/^[^\r\n]*$/, 'must be one line');

/**
 * What replaces or corrects a PRD, FDD or ADR, what it replaces or corrects, and why it
 * was deprecated. Each ID is of the document's own kind, and the CLI writes them all.
 */
export const documentLinks = (prefix: string) => ({
  superseded_by: artifactRef(prefix).nullable(),
  supersedes: z.array(artifactRef(prefix)).min(1).optional(),
  amended_by: z.array(artifactRef(prefix)).min(1).optional(),
  amends: artifactRef(prefix).optional(),
  deprecated_reason: DeprecatedReason.optional(),
});
/** The keys of {@link documentLinks} a file leaves out while they hold nothing. */
export const OPTIONAL_LINK_FIELDS = ['supersedes', 'amended_by', 'amends', 'deprecated_reason'];
/** Whether a document in `status` may name the one that replaces it. */
export const mayNameReplacement = (status: string): boolean =>
  isInForce(status) || status === 'superseded';
export const OTHER_DIAGRAMS = [
  'flowchart',
  'sequenceDiagram',
  'stateDiagram-v2',
  'erDiagram',
] as const;
/** One Mermaid block: its heading, its diagram type (the first word of the block) and its source. */
export const diagram = <V extends readonly [string, ...string[]]>(kinds: V) =>
  z.object({
    title: z.string().trim().min(1),
    kind: z.enum(kinds),
    code: z.string().trim().min(1),
  });
/** True when no value repeats. */
export const unique = (values: string[]) => new Set(values).size === values.length;
/** True when a section holds content, not "N/A". */
export const filled = <T>(s: T | { notApplicable: string }): s is T =>
  typeof s === 'object' && s !== null && !('notApplicable' in s);
/** One Skeleton line per section: the same keys as the sections. */
export const skeletonOf = <S extends z.ZodRawShape, L extends z.ZodTypeAny>(sections: S, line: L) =>
  z
    .object(
      Object.fromEntries(Object.keys(sections).map((k) => [k, line])) as { [K in keyof S]: L },
    )
    .strict();
