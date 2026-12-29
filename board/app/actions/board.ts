'use server';

// Server actions for what the board pages show, and for one document whole. Reads happen server-side: the browser
// never touches the filesystem or the kodi server's data routes. Both actions answer
// with a model, never an error: an unknown project or an unreachable server gives an
// empty model carrying the reason.

import { loadArtifact, loadBoard, loadDocuments, loadShell } from '@/lib/data';
import type {
  ArtifactResult,
  BoardModel,
  DocumentsModel,
  ShellModel,
} from '@/lib/tickets/types';

export async function getBoard(project: string): Promise<BoardModel> {
  return loadBoard(project);
}

export async function getDocuments(project: string): Promise<DocumentsModel> {
  return loadDocuments(project);
}

export async function getArtifact(project: string, id: string): Promise<ArtifactResult> {
  return loadArtifact(project, id);
}

export async function getShell(): Promise<ShellModel> {
  return loadShell();
}
