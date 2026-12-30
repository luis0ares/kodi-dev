'use client';

// LiveBoard — the client wrapper of the tickets page. Renders the shell, what could
// not be read (if anything), and the <Board> with the sheets the URL names, and keeps
// the model fresh through the project's change stream.

import { getBoard } from '@/app/actions/board';
import type { BoardModel, ShellModel } from '@/lib/tickets/types';
import { Board } from './Board';
import { LoadError } from './Nav';
import { Shell } from './Shell';
import { useLiveModel } from './useLiveModel';

const NO_SHELL: ShellModel = { projects: [], address: '' };

export function LiveBoard({
  initialModel,
  project,
  initialTicket = null,
  initialDoc = null,
  shell = NO_SHELL,
}: {
  initialModel: BoardModel;
  /** The kodi project (`/<project>/tickets`). */
  project: string;
  /** The ticket the URL names (`?ticket=`), open in its sheet on load. */
  initialTicket?: string | null;
  /** The document the URL names over that ticket (`&doc=`). */
  initialDoc?: string | null;
  /** Every project, for the sidebar. */
  shell?: ShellModel;
}) {
  const model = useLiveModel(initialModel, project, getBoard);
  return (
    <Shell shell={shell} project={project} page="tickets" label="Tickets">
      <LoadError error={model.error} />
      <div className="min-h-0 flex-1">
        <Board
          model={model}
          project={project}
          initialTicket={initialTicket}
          initialDoc={initialDoc}
        />
      </div>
    </Shell>
  );
}
