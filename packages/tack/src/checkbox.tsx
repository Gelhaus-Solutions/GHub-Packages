"use client";

import { forwardRef, useId, type HTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx.js";
import { Icon, type IconName } from "./icon.js";
import type { Tone } from "./tone.js";
import { useControllable } from "./use-controllable.js";

interface CheckboxOwn {
  label: ReactNode;
  /** The caller's value when `onChange` is given too, the starting value otherwise. */
  checked?: boolean;
  count?: number;
  icon?: IconName;
  iconTone?: Tone;
  onChange?: (checked: boolean) => void;
}
export type CheckboxProps = CheckboxOwn &
  Omit<
    HTMLAttributes<HTMLDivElement>,
    keyof CheckboxOwn | "children" | "onClick" | "onKeyDown" | "role" | "tabIndex"
  >;

/** A filter option in the filter column: box, optional icon, label and count. Space and Enter toggle it. */
export const Checkbox = forwardRef<HTMLDivElement, CheckboxProps>(function Checkbox(
  { label, checked, count, icon, iconTone, onChange, className, ...rest },
  ref,
) {
  const [on, set] = useControllable<boolean>(checked, onChange, !!checked);
  const base = useId();
  const labelId = `${base}-label`;
  const countId = `${base}-count`;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      set(!on);
    }
  }

  return (
    <div
      {...rest}
      ref={ref}
      className={cx("gt-check", className)}
      role="checkbox"
      tabIndex={0}
      aria-checked={on}
      aria-labelledby={labelId}
      aria-describedby={count != null ? countId : undefined}
      onClick={() => set(!on)}
      onKeyDown={onKeyDown}
    >
      <span className="gt-check-box" aria-hidden="true">
        {on ? <Icon name="check" size={9} strokeWidth={2.6} /> : null}
      </span>
      {icon ? <Icon name={icon} size={13} color={iconTone} /> : null}
      <span id={labelId} className="gt-check-label">
        {label}
      </span>
      {count != null ? (
        <span id={countId} className="gt-check-count">
          {count}
        </span>
      ) : null}
    </div>
  );
});
