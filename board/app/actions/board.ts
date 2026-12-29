'use server';

// Server actions for what the board pages show. Reads happen server-side: the browser
// never touches the filesystem or the kodi server's data routes. Both actions answer
// with a model, never an error: an unknown project or an unreachable server gives an
// empty model carrying the reason.

import { loadBoard, loadDocuments } from '@/lib/data';
import type { BoardModel, DocumentsModel } from '@/lib/tickets/types';

export async function getBoard(project: string): Promise<BoardModel> {
  return loadBoard(project);
}

export async function getDocuments(project: string): Promise<DocumentsModel> {
  return loadDocuments(project);
}
