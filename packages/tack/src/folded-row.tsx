"use client";

import { useId, useState, type HTMLAttributes, type ReactNode } from "react";
import { cx } from "./cx.js";
import { Icon } from "./icon.js";

interface FoldedRowOwn {
  label: ReactNode;
  value?: ReactNode;
  summary?: ReactNode;
  /** Whether it starts open. */
  open?: boolean;
}
export type FoldedRowProps = FoldedRowOwn &
  Omit<HTMLAttributes<HTMLDivElement>, keyof FoldedRowOwn>;

/** A collapsed detail: chevron, uppercase label, a mono value, a one line summary and Show or Hide. */
export function FoldedRow({
  label,
  value,
  summary,
  open = false,
  children,
  className,
  ...rest
}: FoldedRowProps) {
  const [shown, setShown] = useState(open);
  const bodyId = useId();
  return (
    <div {...rest} className={cx("gt-fold", className)} data-open={shown ? "true" : "false"}>
      <button
        type="button"
        className="gt-fold-head"
        aria-expanded={shown}
        aria-controls={shown && children ? bodyId : undefined}
        onClick={() => setShown(!shown)}
      >
        <span className="gt-fold-chev">
          <Icon name="chevron-right" size={12} strokeWidth={2} />
        </span>
        <span className="gt-fold-label">{label}</span>
        {value != null ? <span className="gt-fold-value">{value}</span> : null}
        <span className="gt-fold-summary">{summary}</span>
        <span className="gt-fold-toggle">{shown ? "Hide" : "Show"}</span>
      </button>
      {shown && children ? (
        <div id={bodyId} className="gt-fold-body">
          {children}
        </div>
      ) : null}
    </div>
  );
}
