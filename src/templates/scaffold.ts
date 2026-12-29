import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { packagedAssetsDir } from '../assets.js';
import { splitFrontMatter, stripComments } from './markdown.js';
import type { TemplateDef } from './registry.js';
import { renderFrontMatter } from './render.js';

/** The packaged template file of one artifact type, as its author wrote it. */
export function readTemplate(def: TemplateDef, assetsDir = packagedAssetsDir()): string {
  return readFileSync(join(assetsDir, 'templates', def.template), 'utf-8');
}

/**
 * A new, empty artifact from its template: the front matter is the one given, the
 * title is its name, and every comment of the template is gone. The Skeleton and the
 * sections are the template's own.
 */
export function scaffold(
  def: TemplateDef,
  frontMatter: Record<string, unknown>,
  assetsDir?: string,
): string {
  const template = readTemplate(def, assetsDir);
  const split = splitFrontMatter(template);
  if (!split) throw new Error(`template ${def.template} has no front matter block`);
  const body = stripComments(split.body).replace(
    /^# \{name\}$/m,
    () => `# ${String(frontMatter.name ?? '')}`,
  );
  return renderFrontMatter(frontMatter, def.frontMatterFields) + '\n' + body;
}
