// SheetHistoryBar — the history controls at the head of a sheet: Back and Forward,
// where the open entry sits ("n / m"), and the trail of entries, each a button that
// jumps to it. Drawn inside the sheet's own header, beside its other controls.

import type { SheetHistory } from './useArtifactHistory';

export function SheetHistoryBar({
  nav,
  label,
  compact = false,
}: {
  nav: SheetHistory;
  /** The trail's accessible name. */
  label: string;
  /** Tighter spacing, with Forward and the trail hidden on a phone. */
  compact?: boolean;
}) {
  const phoneHidden = compact ? 'max-sm:hidden' : '';
  return (
    <>
      <button
        type="button"
        className="btn btn-square btn-ghost btn-sm"
        onClick={nav.back}
        disabled={!nav.canBack}
        aria-label="Back"
        title="Back"
      >
        ←
      </button>
      <button
        type="button"
        className={`btn btn-square btn-ghost btn-sm ${phoneHidden}`}
        onClick={nav.forward}
        disabled={!nav.canForward}
        aria-label="Forward"
        title="Forward"
      >
        →
      </button>
      <span className={`text-xs opacity-60 ${compact ? 'mx-1.5' : ''}`}>
        {nav.at + 1} / {nav.history.length}
      </span>
      <nav
        aria-label={label}
        className={`flex flex-wrap items-center gap-1 ${compact ? phoneHidden : 'ml-2'}`}
      >
        {nav.history.map((entry, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <span className="text-xs opacity-40">›</span>}
            <button
              type="button"
              onClick={() => nav.jump(i)}
              aria-current={i === nav.at ? 'page' : undefined}
              className={`rounded px-1.5 py-0.5 font-mono text-xs ${i === nav.at ? 'bg-neutral text-neutral-content' : 'opacity-60 hover:opacity-100'}`}
            >
              {entry}
            </button>
          </span>
        ))}
      </nav>
    </>
  );
}
