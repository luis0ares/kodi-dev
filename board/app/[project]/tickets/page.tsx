import { notFound } from 'next/navigation';
import { getBoard, getShell } from '@/app/actions/board';
import { LiveBoard } from '@/app/components/LiveBoard';
import { projectRoot } from '@/lib/projects';

// A kodi project's board, served by the kodi server at `/<project>/tickets`. Read on
// every request: the tickets change under it.
export const dynamic = 'force-dynamic';

export default async function ProjectBoard({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ ticket?: string | string[]; doc?: string | string[] }>;
}) {
  const { project } = await params;
  const { ticket, doc } = await searchParams;
  if (projectRoot(project) === null) notFound();
  const [model, shell] = await Promise.all([getBoard(project), getShell()]);
  return (
    <LiveBoard
      initialModel={model}
      project={project}
      initialTicket={typeof ticket === 'string' ? ticket : null}
      initialDoc={typeof doc === 'string' ? doc : null}
      shell={shell}
    />
  );
}
