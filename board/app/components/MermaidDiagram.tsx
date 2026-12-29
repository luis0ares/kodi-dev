'use client';

// MermaidDiagram — a ```mermaid block of a document, drawn as a diagram. Mermaid is
// loaded only when a diagram is shown, runs with `securityLevel: 'strict'` (its labels
// are text, its output sanitized, no click handlers, no HTML), and follows the page's
// light or dark theme. A diagram Mermaid cannot read shows its source and the reason.

import { useEffect, useId, useRef, useState } from 'react';

type State = { svg: string } | { error: string } | null;

/** Whether the page is drawn dark: daisyUI's theme, else the system's. */
function isDark(): boolean {
  const theme = document.documentElement.getAttribute('data-theme');
  if (theme) return theme.includes('dark');
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

export function MermaidDiagram({ code }: { code: string }) {
  const id = `mermaid-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  const [state, setState] = useState<State>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const { default: mermaid } = await import('mermaid');
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: isDark() ? 'dark' : 'default',
        });
        const { svg } = await mermaid.render(id, code);
        if (live) setState({ svg });
      } catch (e) {
        if (live) setState({ error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      live = false;
    };
  }, [id, code]);

  useEffect(() => {
    // Mermaid's own sanitized SVG, set as markup: the one place the sheet draws any.
    if (box.current && state && 'svg' in state) box.current.innerHTML = state.svg;
  }, [state]);

  if (state && 'error' in state) {
    return (
      <figure className="flex flex-col gap-2">
        <pre className="overflow-x-auto rounded-box bg-base-200 p-3 font-mono text-xs">
          <code>{code}</code>
        </pre>
        <figcaption role="note" className="text-xs text-warning">
          This diagram could not be drawn: {state.error}
        </figcaption>
      </figure>
    );
  }
  return (
    <figure
      aria-label="Diagram"
      aria-busy={state === null}
      className="overflow-x-auto rounded-box border border-base-300 bg-base-100 p-3"
    >
      {state === null && <div className="skeleton h-32 w-full" />}
      <div ref={box} className="flex justify-center [&_svg]:h-auto [&_svg]:max-w-full" />
    </figure>
  );
}
