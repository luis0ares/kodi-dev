'use client';

// LiveDocuments — the client wrapper of the documents page: the tabs, what could not
// be read (if anything), the tree of each planning, and the sheet a document opens in,
// all kept fresh through the project's change stream.

import { getDocuments } from '@/app/actions/board';
import type { DocumentsModel } from '@/lib/tickets/types';
import { ArtifactSheet } from './ArtifactSheet';
import { Documents } from './Documents';
import { LoadError, Nav } from './Nav';
import { useArtifactHistory } from './useArtifactHistory';
import { useLiveModel } from './useLiveModel';

export function LiveDocuments({
  initialModel,
  project,
  initialDoc = null,
}: {
  initialModel: DocumentsModel;
  /** The kodi project (`/<project>/documents`). */
  project: string;
  /** The document the URL names (`?doc=`), open in the sheet on load. */
  initialDoc?: string | null;
}) {
  const model = useLiveModel(initialModel, project, getDocuments);
  const nav = useArtifactHistory(initialDoc);
  return (
    <div className="flex min-h-screen flex-col">
      <Nav project={project} current="documents" />
      <LoadError error={model.error} />
      <Documents model={model} onOpen={nav.open} />
      <ArtifactSheet project={project} nav={nav} version={model} />
    </div>
  );
}
