import { Command } from 'commander';
import {
  artifactPath,
  galleryPath,
  humanDate,
  listArtifacts,
  type Artifact,
} from '../artifacts.js';
import { findProjectRoot } from '../config.js';
import { readlinePrompter, type Prompter } from '../prompt.js';
import { designFolder, ensureServer, registerProject, type DesignFolder } from '../server.js';
import { tryOpenBrowser } from '../browser.js';

/**
 * `kodi artifacts` — the design folder (`paths.design`), at a glance.
 *
 * Interactive: a list whose first choice opens this project's gallery in the browser
 * (every artifact as a card with a live miniature) and whose other choices open one
 * artifact directly. `kodi artifacts <slug>` opens one without the list.
 *
 * Both are pages of the kodi server (`/<project>/artifacts` and
 * `/<project>/artifacts/<slug>/`), started in the background when it is not running.
 * The URL is printed only when no browser could be opened.
 */

/** Open `url` in the browser; print it when that fails, so it can be opened by hand. */
export async function openOrPrint(url: string): Promise<void> {
  if (!(await tryOpenBrowser(url))) process.stdout.write(`${url}\n`);
}

/** One line per artifact, aligned: slug, status, date, and what is notable. */
export function artifactLines(artifacts: Artifact[]): string[] {
  const w = Math.max(0, ...artifacts.map((a) => a.slug.length));
  return artifacts.map((a) => {
    const notes = [
      a.staleSince ? 'stale' : '',
      a.entry.kind === 'link' ? 'link' : '',
      a.entry.kind === 'none' ? 'no preview' : '',
    ].filter(Boolean);
    return [a.slug.padEnd(w), a.status.padEnd(8), humanDate(a.date).padStart(11), ...notes]
      .join('   ')
      .trimEnd();
  });
}

export const GALLERY_CHOICE = 'The gallery, in the browser';

/** The interactive list: the gallery first, then each artifact. */
export async function pick(
  prompter: Prompter,
  folder: DesignFolder,
  artifacts: Artifact[],
): Promise<Artifact | 'gallery'> {
  const lines = artifactLines(artifacts);
  const choice = await prompter.select(
    `Open what? ${folder.rel} · ${artifacts.length} artifact${artifacts.length === 1 ? '' : 's'}`,
    [GALLERY_CHOICE, ...lines],
  );
  const i = lines.indexOf(choice);
  return i < 0 ? 'gallery' : artifacts[i];
}

export function registerArtifactsCommand(
  program: Command,
  version: string,
  prompter: () => Prompter = readlinePrompter,
): void {
  program
    .command('artifacts')
    .description(
      'List the design artifacts; open the gallery in the browser, or one artifact directly',
    )
    .argument('[slug]', 'open this artifact directly')
    .option('--gallery', 'open the gallery without asking')
    .option('--list', 'print the artifacts and exit')
    .action(async (slug: string | undefined, o) => {
      const root = findProjectRoot();
      const project = registerProject(root);
      const folder = designFolder(root);
      const artifacts = listArtifacts(folder.dir);
      const gallery = async () =>
        openOrPrint(`${await ensureServer(version)}${galleryPath(project)}`);
      const one = async (a: Artifact) =>
        openOrPrint(`${await ensureServer(version)}${artifactPath(project, a.slug)}`);

      if (o.gallery) return gallery();
      if (slug) {
        const a = artifacts.find((x) => x.slug === slug.replace(/\/+$/, ''));
        if (!a) {
          throw new Error(
            `no artifact "${slug}" in ${folder.rel}/` +
              (artifacts.length
                ? `: ${artifacts.map((x) => x.slug).join(', ')}`
                : ' (it has none yet)'),
          );
        }
        return one(a);
      }
      if (artifacts.length === 0) {
        process.stdout.write(
          `No artifacts in ${folder.rel}/ yet. Run /kodi-design <story> to make one.\n`,
        );
        return;
      }
      if (o.list || !process.stdin.isTTY) {
        process.stdout.write(`${artifactLines(artifacts).join('\n')}\n`);
        return;
      }
      const choice = await pick(prompter(), folder, artifacts);
      return choice === 'gallery' ? gallery() : one(choice);
    });
}
