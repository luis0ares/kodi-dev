// The live-watch stream of one kodi project (`/<project>/tickets/events`): a bare
// `change` trigger whenever something moves under that project's HLD folder. The
// tickets page and the documents page both listen to it.

import { changeStream, methodNotAllowed } from '@/lib/watch/change-stream';
import { hldDirFor } from '@/lib/projects';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ project: string }> },
): Promise<Response> {
  const { project } = await params;
  const dir = hldDirFor(project);
  if (dir === null) return new Response('Not Found', { status: 404 });
  return changeStream(request, dir);
}

export async function POST(): Promise<Response> {
  return methodNotAllowed();
}
export async function PUT(): Promise<Response> {
  return methodNotAllowed();
}
export async function PATCH(): Promise<Response> {
  return methodNotAllowed();
}
export async function DELETE(): Promise<Response> {
  return methodNotAllowed();
}
export async function HEAD(): Promise<Response> {
  return methodNotAllowed();
}
export async function OPTIONS(): Promise<Response> {
  return methodNotAllowed();
}
