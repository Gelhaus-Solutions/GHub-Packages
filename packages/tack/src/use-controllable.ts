"use client";

import { useCallback, useState } from "react";

/**
 * A value that is the caller's when the caller gives both the value and a
 * change handler, and the component's own otherwise, seeded with `initial`.
 */
export function useControllable<T>(
  value: T | null | undefined,
  onChange: ((next: T) => void) | undefined,
  initial: T,
): [T, (next: T) => void] {
  const [inner, setInner] = useState<T>(initial);
  const controlled = value != null && onChange !== undefined;
  const set = useCallback(
    (next: T) => {
      setInner(next);
      onChange?.(next);
    },
    [onChange],
  );
  return [controlled ? (value as T) : inner, set];
}
