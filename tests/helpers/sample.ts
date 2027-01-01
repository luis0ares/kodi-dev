import { z } from 'zod';

/** Strings tried, in order, for a string schema: free text first, then each ID shape. */
const CANDIDATES = [
  'Sample text',
  'We will do it',
  'sample-slug',
  'Ada Lovelace <ada@example.com>',
  '2026-12-27 14:30 (UTC-03:00)',
  ...['G', 'FR', 'NFR', 'US', 'UC', 'AF', 'BR', 'ST'].map((p) => `${p}-01`),
  ...['HLD', 'PRD', 'FDD', 'ADR', 'TASK'].map((p) => `${p}-0001`),
];

/** A value the schema accepts, built by walking it: one row per list, every cell filled. */
export function sample(schema: z.ZodTypeAny): unknown {
  const def = schema._def;
  switch (def.typeName) {
    case z.ZodFirstPartyTypeKind.ZodString: {
      const hit = CANDIDATES.find((c) => schema.safeParse(c).success);
      if (hit === undefined) throw new Error('no candidate string fits a schema');
      return hit;
    }
    case z.ZodFirstPartyTypeKind.ZodNumber:
      return schema.safeParse(0).success ? 0 : 1;
    case z.ZodFirstPartyTypeKind.ZodBoolean:
      return true;
    case z.ZodFirstPartyTypeKind.ZodLiteral:
      return def.value;
    case z.ZodFirstPartyTypeKind.ZodEnum:
      return def.values[0];
    case z.ZodFirstPartyTypeKind.ZodNullable:
      return null;
    case z.ZodFirstPartyTypeKind.ZodOptional:
      return def.innerType._def.typeName === z.ZodFirstPartyTypeKind.ZodNever
        ? undefined
        : sample(def.innerType);
    case z.ZodFirstPartyTypeKind.ZodEffects:
      return sample(def.schema);
    case z.ZodFirstPartyTypeKind.ZodArray:
      return schema.safeParse([sample(def.type)]).success ? [sample(def.type)] : [];
    case z.ZodFirstPartyTypeKind.ZodUnion: {
      // A section is "N/A" or its content: take the content.
      const options = def.options as z.ZodTypeAny[];
      const content = options.find(
        (o) => !(o instanceof z.ZodObject && 'notApplicable' in o.shape),
      );
      return sample(content ?? options[0]);
    }
    case z.ZodFirstPartyTypeKind.ZodObject: {
      const shape = (schema as z.ZodObject<z.ZodRawShape>).shape;
      const out: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(shape)) {
        // The one sub task of a sample has no other to depend on.
        const v = key === 'dependsOn' ? [] : sample(value);
        if (v !== undefined) out[key] = v;
      }
      // A diagram's kind is the first word of its code.
      if ('kind' in out && 'code' in out) out.code = `${String(out.kind)}\n    A --> B`;
      return out;
    }
    default:
      throw new Error(`sample: unhandled schema ${String(def.typeName)}`);
  }
}
