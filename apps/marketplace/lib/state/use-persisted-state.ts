"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * State mirrored into localStorage.
 *
 * Starts from `initial` on both server and first client render so the markup
 * matches and React does not report a hydration mismatch, then adopts the
 * stored value in an effect. `ready` tells callers whether the stored value
 * has been read yet, so they can avoid flashing an empty cart.
 */
export function usePersistedState<T>(
  key: string,
  initial: T,
  parse: (raw: unknown) => T | null,
): [T, (next: T | ((current: T) => T)) => void, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = parse(JSON.parse(raw) as unknown);
        if (parsed !== null) setValue(parsed);
      }
    } catch {
      // Corrupt or unavailable storage (private mode, quota). Start fresh
      // rather than breaking the page.
    } finally {
      setReady(true);
    }
    // `parse` is intentionally omitted: callers pass an inline function and
    // the stored value only needs reading once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Quota exceeded or storage disabled — the in-memory state still works.
    }
  }, [key, value, ready]);

  const update = useCallback((next: T | ((current: T) => T)) => {
    setValue((current) =>
      typeof next === "function" ? (next as (c: T) => T)(current) : next,
    );
  }, []);

  return [value, update, ready];
}
