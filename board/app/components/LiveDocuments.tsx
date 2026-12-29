'use client';

// LiveDocuments — the client wrapper of the documents page: the tabs, what could not
// be read (if anything), and the tree of each planning, kept fresh through the
// project's change stream.

import { getDocuments } from '@/app/actions/board';
import type { DocumentsModel } from '@/lib/tickets/types';
import { Documents } from './Documents';
import { LoadError, Nav } from './Nav';
import { useLiveModel } from './useLiveModel';

export function LiveDocuments({
  initialModel,
  project,
}: {
  initialModel: DocumentsModel;
  /** The kodi project (`/<project>/documents`). */
  project: string;
}) {
  const model = useLiveModel(initialModel, project, getDocuments);
  return (
    <div className="flex min-h-screen flex-col">
      <Nav project={project} current="documents" />
      <LoadError error={model.error} />
      <Documents model={model} />
    </div>
  );
}
