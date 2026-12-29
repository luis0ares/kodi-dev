'use client';

// The live wiring both board pages share. Holds the model the server rendered with
// and, on each `change` tick of the project's event stream, asks the server for a
// fresh one. The stream is a bare trigger: the browser never reads the filesystem
// and never parses data from the stream.

import { useEffect, useRef, useState } from 'react';

export function useLiveModel<T>(
  initial: T,
  project: string,
  /** A server action that returns the fresh model. It answers, it does not throw. */
  load: (project: string) => Promise<T>,
): T {
  const [model, setModel] = useState<T>(initial);

  // Guards against a late refetch resolving after unmount, and against
  // overlapping refetches from a rapid burst of change signals.
  const activeRef = useRef(true);
  const inFlightRef = useRef(false);
  const pendingRef = useRef(false);

  useEffect(() => {
    activeRef.current = true;

    async function refetch(): Promise<void> {
      if (inFlightRef.current) {
        // A refetch is already running — remember to run once more after it,
        // so we never miss the latest state but never pile up requests.
        pendingRef.current = true;
        return;
      }
      inFlightRef.current = true;
      try {
        do {
          pendingRef.current = false;
          const fresh = await load(project);
          if (!activeRef.current) return;
          setModel(fresh);
        } while (pendingRef.current && activeRef.current);
      } catch {
        // A transient failure must not break the live channel; the next change
        // signal will retry.
      } finally {
        inFlightRef.current = false;
      }
    }

    // Same-origin path — no baked absolute host.
    const source = new EventSource(`/${encodeURIComponent(project)}/tickets/events`);
    source.addEventListener('change', () => {
      void refetch();
    });

    return () => {
      activeRef.current = false;
      source.close();
    };
  }, [project, load]);

  return model;
}
