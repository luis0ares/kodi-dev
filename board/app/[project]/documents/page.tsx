import { notFound } from 'next/navigation';
import { getDocuments, getShell } from '@/app/actions/board';
import { LiveDocuments } from '@/app/components/LiveDocuments';
import { projectRoot } from '@/lib/projects';

// A kodi project's planning documents, served by the kodi server at
// `/<project>/documents`. Read on every request: the documents change under it.
export const dynamic = 'force-dynamic';

export default async function ProjectDocuments({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ doc?: string | string[] }>;
}) {
  const { project } = await params;
  const { doc } = await searchParams;
  if (projectRoot(project) === null) notFound();
  const [model, shell] = await Promise.all([getDocuments(project), getShell()]);
  return (
    <LiveDocuments
      initialModel={model}
      project={project}
      initialDoc={typeof doc === 'string' ? doc : null}
      shell={shell}
    />
  );
}
