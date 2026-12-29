import { notFound } from 'next/navigation';
import { getDocuments } from '@/app/actions/board';
import { LiveDocuments } from '@/app/components/LiveDocuments';
import { projectRoot } from '@/lib/projects';

// A kodi project's planning documents, served by the kodi server at
// `/<project>/documents`. Read on every request: the documents change under it.
export const dynamic = 'force-dynamic';

export default async function ProjectDocuments({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project } = await params;
  if (projectRoot(project) === null) notFound();
  const model = await getDocuments(project);
  return <LiveDocuments initialModel={model} project={project} />;
}
