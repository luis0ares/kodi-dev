// What could not be read, said once above a page.

/** What could not be read, said once above the page. Absent when there is nothing to say. */
export function LoadError({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <div role="alert" className="alert alert-warning alert-soft mx-4 mt-4 text-sm">
      <span className="break-words">{error}</span>
    </div>
  );
}
