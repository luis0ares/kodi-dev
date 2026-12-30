import { useEffect } from 'react';

// How many sheets hold the page still, and the overflow the page had before the first.
let holders = 0;
let before = '';

/**
 * Keeps the page under a sheet from scrolling while `active`. Sheets stacked over one
 * another share one lock: the page's own overflow comes back when the last one lets
 * go, whatever order they close in.
 */
export function usePageScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const { style } = document.documentElement;
    if (holders === 0) {
      before = style.overflow;
      style.overflow = 'hidden';
    }
    holders += 1;
    return () => {
      holders -= 1;
      if (holders === 0) style.overflow = before;
    };
  }, [active]);
}
