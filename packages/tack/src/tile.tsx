import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx.js";
import { Icon, type IconName } from "./icon.js";
import type { Treatment } from "./layout.js";
import { renderSlot, type Slot } from "./slot.js";
import { toneColor, type Tone } from "./tone.js";

interface TileOwn {
  /** A ring meter or an icon. */
  lead?: Slot;
  title: ReactNode;
  meta?: ReactNode;
  /** One line of state, in its tone. */
  text?: ReactNode;
  textTone?: Tone;
  textIcon?: IconName;
  treatment?: Treatment;
}
export type TileProps = TileOwn & Omit<HTMLAttributes<HTMLDivElement>, keyof TileOwn>;

/** One thing at a glance: a lead, a name, a qualifier and one line of state. Order tiles blocked first. */
export function Tile({
  lead,
  title,
  meta,
  text,
  textTone = "secondary",
  textIcon,
  treatment = "default",
  className,
  ...rest
}: TileProps) {
  return (
    <div
      {...rest}
      className={cx("gt-tile", treatment !== "default" && `gt-tile-${treatment}`, className)}
    >
      {renderSlot(lead)}
      <div className="gt-tile-body">
        <div className="gt-tile-head">
          <span className="gt-tile-name">{title}</span>
          {meta ? <span className="gt-tile-project">{meta}</span> : null}
        </div>
        {text ? (
          <span className="gt-tile-now" style={{ color: toneColor(textTone) }}>
            {textIcon ? <Icon name={textIcon} size={10} strokeWidth={2} /> : null}
            {text}
          </span>
        ) : null}
      </div>
    </div>
  );
}
