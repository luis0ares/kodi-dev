'use client';

// LiveDocuments — the client wrapper of the documents page: the shell, what could not
// be read (if anything), the tree of each planning, and the sheet a document opens in,
// all kept fresh through the project's change stream.

import { getDocuments } from '@/app/actions/board';
import type { DocumentsModel, ShellModel } from '@/lib/tickets/types';
import { ArtifactSheet } from './ArtifactSheet';
import { Documents } from './Documents';
import { LoadError } from './Nav';
import { Shell } from './Shell';
import { useArtifactHistory } from './useArtifactHistory';
import { useLiveModel } from './useLiveModel';

const NO_SHELL: ShellModel = { projects: [], address: '' };

export function LiveDocuments({
  initialModel,
  project,
  initialDoc = null,
  shell = NO_SHELL,
}: {
  initialModel: DocumentsModel;
  /** The kodi project (`/<project>/documents`). */
  project: string;
  /** The document the URL names (`?doc=`), open in the sheet on load. */
  initialDoc?: string | null;
  /** Every project, for the sidebar. */
  shell?: ShellModel;
}) {
  const model = useLiveModel(initialModel, project, getDocuments);
  const nav = useArtifactHistory(initialDoc);
  return (
    <Shell shell={shell} project={project} page="documents" label="Documents">
      <LoadError error={model.error} />
      <Documents model={model} onOpen={nav.open} />
      <ArtifactSheet project={project} nav={nav} version={model} />
    </Shell>
  );
}
