// SSE live-watch endpoint (KODI-013 / ADR-0002 §2.5).
//
// GET-only, same-origin, localhost-only Server-Sent Events stream. On connect it
// subscribes to the directory watcher (lib/watch/status-watch) and, on each
// debounced change signal, enqueues a BARE `change` event whose only data is an
// opaque monotonic tick. NO ticket data ever crosses the wire (SC-1): the stream
// is a trigger, the browser re-reads via the getBoard() server action.
//
// This route does NO fs writes and NO query/body-driven path reads. fs.watch
// needs the Node runtime (NOT edge), and the stream must never be cached.

import { changeStream, methodNotAllowed } from '@/lib/watch/change-stream';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return changeStream(request);
}

/** Any non-GET method → 405 (SC-8). */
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
