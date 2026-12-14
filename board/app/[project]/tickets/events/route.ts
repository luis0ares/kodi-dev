// The live-watch stream of one kodi project's board (`/<project>/tickets/events`):
// the same bare `change` trigger as /events, on that project's tickets folder.

import { changeStream, methodNotAllowed } from '@/lib/watch/change-stream';
import { ticketsDirFor } from '@/lib/projects';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ project: string }> },
): Promise<Response> {
  const { project } = await params;
  const dir = ticketsDirFor(project);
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
