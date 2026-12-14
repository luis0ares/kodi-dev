'use server';

// Server action for the board read path (R-014: reads happen server-side via
// server actions; the browser never touches the filesystem). With a project, it
// reads that kodi project's tickets folder (lib/projects); without one, the folder
// `process.env.KODI_TICKETS_DIR` names. Assembles the §7 board model.
//
// Unknown project, absent/empty env or missing status.yaml → an empty board, never
// an error (ADR-0002 §2.5). The whole path is read-only (R-014/SR-6).

import { ticketsDirFor } from '@/lib/projects';
import { buildBoard } from '@/lib/tickets/board';
import type { BoardModel } from '@/lib/tickets/types';

export async function getBoard(project?: string): Promise<BoardModel> {
  if (project !== undefined) return buildBoard(ticketsDirFor(project) ?? undefined);
  return buildBoard(process.env.KODI_TICKETS_DIR);
}
