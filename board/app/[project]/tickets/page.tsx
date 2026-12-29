import { notFound } from 'next/navigation';
import { getBoard, getShell } from '@/app/actions/board';
import { LiveBoard } from '@/app/components/LiveBoard';
import { projectRoot } from '@/lib/projects';

// A kodi project's board, served by the kodi server at `/<project>/tickets`. Read on
// every request: the tickets change under it.
export const dynamic = 'force-dynamic';

export default async function ProjectBoard({ params }: { params: Promise<{ project: string }> }) {
  const { project } = await params;
  if (projectRoot(project) === null) notFound();
  const [model, shell] = await Promise.all([getBoard(project), getShell()]);
  return <LiveBoard initialModel={model} project={project} shell={shell} />;
}
