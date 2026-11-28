"use client";

import { useEffect, useId, useRef, type HTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "./cx.js";
import { focusablesIn } from "./focus.js";
import { Icon } from "./icon.js";

interface SheetOwn {
  title: ReactNode;
  /** 540 to 640 px; 560 by default. */
  width?: number;
  onClose?: () => void;
  /** What it costs, stated before anything starts. */
  footnote?: ReactNode;
  /** Cancel, then the primary verb. */
  actions?: ReactNode;
  /** Draws the sheet over the page in a scrim: focus is trapped, Escape and a click on the scrim close it, the page behind does not scroll. */
  modal?: boolean;
  open?: boolean;
  closeLabel?: string;
}
export type SheetProps = SheetOwn & Omit<HTMLAttributes<HTMLDivElement>, keyof SheetOwn>;

/**
 * A side sheet for a short task. By default the panel alone, in place. With
 * `modal` it is a dialog over the page: focus moves into it, Tab stays inside
 * it, Escape closes it and focus returns to what had it before.
 */
export function Sheet({
  title,
  width = 560,
  onClose,
  footnote,
  actions,
  modal = false,
  open = true,
  closeLabel = "Close",
  children,
  className,
  style,
  ...rest
}: SheetProps) {
  const base = useId();
  const titleId = `${base}-title`;
  const panel = useRef<HTMLDivElement>(null);
  const scrimPressed = useRef(false);
  const closing = useRef(onClose);
  closing.current = onClose;
  const active = modal && open;

  useEffect(() => {
    if (!active) return;
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closing.current?.();
        return;
      }
      if (event.key !== "Tab" || panel.current === null) return;
      const focusable = focusablesIn(panel.current);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) {
        event.preventDefault();
        return;
      }
      const inside = panel.current.contains(document.activeElement);
      if (
        event.shiftKey &&
        (document.activeElement === first || !inside || document.activeElement === panel.current)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, [active]);

  if (!open) return null;

  const panelNode = (
    <div
      {...rest}
      ref={panel}
      className={cx("gt-sheet", className)}
      role="dialog"
      aria-modal={modal ? true : undefined}
      aria-labelledby={titleId}
      tabIndex={modal ? -1 : undefined}
      style={{ width, ...style }}
    >
      <div className="gt-sheet-head">
        <span id={titleId} className="gt-sheet-title">
          {title}
        </span>
        <button type="button" className="gt-sheet-close" aria-label={closeLabel} onClick={onClose}>
          <Icon name="close" size={14} />
        </button>
      </div>
      <div className="gt-sheet-body">
        {children}
        {footnote || actions ? (
          <div className="gt-sheet-foot">
            {footnote ? <span className="gt-sheet-foot-note">{footnote}</span> : null}
            {actions ? <span className="gt-sheet-foot-actions">{actions}</span> : null}
          </div>
        ) : null}
      </div>
    </div>
  );

  if (!modal) return panelNode;
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="gt-scrim"
      onMouseDown={(event) => {
        scrimPressed.current = event.target === event.currentTarget;
      }}
      onMouseUp={(event) => {
        if (scrimPressed.current && event.target === event.currentTarget) onClose?.();
        scrimPressed.current = false;
      }}
    >
      {panelNode}
    </div>,
    document.body,
  );
}
