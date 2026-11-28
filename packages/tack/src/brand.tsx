import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx.js";
import { renderSlot, type Slot } from "./slot.js";

/** An app's brand for the rail and lockups. `mark` is an element or a component; leave it out to set the name in plain type. */
export interface Brand {
  name: ReactNode;
  subtitle?: ReactNode;
  mark?: Slot;
}

export type LockupProps = Brand & Omit<HTMLAttributes<HTMLSpanElement>, keyof Brand>;

/** Any app's lockup: its mark, its name at 600 14 and a mono subtitle. */
export function Lockup({ mark, name, subtitle, className, ...rest }: LockupProps) {
  return (
    <span {...rest} className={cx("gt-lockup", className)}>
      {renderSlot(mark)}
      <span className="gt-lockup-text">
        <span className="gt-lockup-name">{name}</span>
        {subtitle ? <span className="gt-lockup-sub">{subtitle}</span> : null}
      </span>
    </span>
  );
}
