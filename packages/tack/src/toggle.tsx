"use client";

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cx } from "./cx.js";
import { useControllable } from "./use-controllable.js";

interface ToggleOwn {
  /** The caller's value when `onChange` is given too, the starting value otherwise. */
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  label?: ReactNode;
}
export type ToggleProps = ToggleOwn &
  Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    keyof ToggleOwn | "children" | "onClick" | "role" | "type"
  >;

/** An on and off switch. Without a visible `label`, give it an `aria-label`. */
export const Toggle = forwardRef<HTMLButtonElement, ToggleProps>(function Toggle(
  { checked, onChange, label, className, ...rest },
  ref,
) {
  const [on, set] = useControllable<boolean>(checked, onChange, !!checked);
  return (
    <button
      {...rest}
      ref={ref}
      type="button"
      className={cx("gt-toggle", className)}
      role="switch"
      aria-checked={on}
      onClick={() => set(!on)}
    >
      <span className="gt-toggle-track">
        <span className="gt-toggle-knob" />
      </span>
      {label ? <span>{label}</span> : null}
    </button>
  );
});
