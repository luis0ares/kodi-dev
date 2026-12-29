'use client';

// LiveBoard — the client wrapper of the tickets page. Renders the tabs, what could
// not be read (if anything), and the pure <Board>, and keeps the model fresh through
// the project's change stream.

import { getBoard } from '@/app/actions/board';
import type { BoardModel } from '@/lib/tickets/types';
import { Board } from './Board';
import { LoadError, Nav } from './Nav';
import { useLiveModel } from './useLiveModel';

export function LiveBoard({
  initialModel,
  project,
}: {
  initialModel: BoardModel;
  /** The kodi project (`/<project>/tickets`). */
  project: string;
}) {
  const model = useLiveModel(initialModel, project, getBoard);
  return (
    <div className="flex h-screen flex-col">
      <Nav project={project} current="tickets" />
      <LoadError error={model.error} />
      <div className="min-h-0 flex-1">
        <Board model={model} />
      </div>
    </div>
  );
}
