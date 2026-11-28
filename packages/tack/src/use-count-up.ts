"use client";

import { useEffect, useRef, useState } from "react";

/** The numeral half of ring.fill: it counts to a new value over 600 ms. */
const COUNT_UP_MS = 600;

/**
 * Counts from the shown value to `target` over 600 ms on the entrance curve.
 * The first value it is given is shown as it is, and with reduced motion every
 * value is: it reports a change, it does not decorate a load.
 */
export function useCountUp(target: number, reduced: boolean): number {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  const seeded = useRef(false);

  useEffect(() => {
    if (!seeded.current || reduced) {
      seeded.current = true;
      from.current = target;
      setValue(target);
      return;
    }

    const start = from.current;
    const delta = target - start;
    if (delta === 0) return;

    let frame = 0;
    // The first frame's own time starts the count: a frame's time can be earlier than
    // performance.now() was when it was asked for, which would start below the old value.
    let began: number | null = null;

    const step = (now: number): void => {
      began ??= now;
      const t = Math.min((now - began) / COUNT_UP_MS, 1);
      setValue(start + delta * (1 - Math.pow(1 - t, 3)));
      if (t < 1) frame = requestAnimationFrame(step);
      else from.current = target;
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, reduced]);

  return value;
}
