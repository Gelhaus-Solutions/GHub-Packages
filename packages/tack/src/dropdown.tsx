"use client";

import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import { Menu, type MenuGroup, type MenuItem, type MenuPosition } from "./menu.js";

interface DropdownOwn {
  /** An uppercase label above the trigger. */
  label?: string;
  value: ReactNode;
  width?: number;
  /** With only this, the trigger is a plain button that opens something of your own. */
  onClick?: () => void;
  /** With groups, the dropdown owns its listbox: it opens a `Menu` below the trigger. */
  groups?: MenuGroup[];
  footer?: ReactNode;
  menuWidth?: number;
  onSelect?: (item: MenuItem, at: MenuPosition) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}
export type DropdownProps = DropdownOwn &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof DropdownOwn | "children">;

/**
 * A dropdown for more than three choices. Never a native select: the trigger
 * opens a listbox, Escape and Tab close it and return focus to the trigger,
 * choosing returns it too.
 */
export const Dropdown = forwardRef<HTMLButtonElement, DropdownProps>(function Dropdown(
  {
    label,
    value,
    width = 188,
    onClick,
    groups,
    footer,
    menuWidth,
    onSelect,
    open: openProp,
    onOpenChange,
    className,
    style,
    ...rest
  },
  ref,
) {
  const base = useId();
  const labelId = `${base}-label`;
  const valueId = `${base}-value`;
  const listId = `${base}-list`;
  const managed = groups !== undefined;
  const [openState, setOpenState] = useState(false);
  const open = managed && (openProp ?? openState);
  const root = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => trigger.current as HTMLButtonElement);

  function setOpen(next: boolean): void {
    setOpenState(next);
    onOpenChange?.(next);
  }

  function close(): void {
    setOpen(false);
    trigger.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent): void => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [open]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (managed && !open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      setOpen(true);
    }
  }

  return (
    <span ref={root} className={cx("gt-dropdown-root", label && "gt-dropdown-label")}>
      {label ? (
        <span id={labelId} className="gt-field-overline">
          {label}
        </span>
      ) : null}
      <button
        {...rest}
        ref={trigger}
        type="button"
        className={cx("gt-dropdown", className)}
        style={{ width, ...style }}
        aria-haspopup="listbox"
        aria-expanded={managed ? open : undefined}
        aria-controls={open ? listId : undefined}
        aria-labelledby={label ? `${labelId} ${valueId}` : undefined}
        onClick={() => {
          onClick?.();
          if (managed) setOpen(!open);
        }}
        onKeyDown={onKeyDown}
      >
        <span id={valueId}>{value}</span>
        <span className="gt-dropdown-chev">
          <Icon name="chevron-down" size={11} strokeWidth={2} />
        </span>
      </button>
      {open && groups ? (
        <div className="gt-dropdown-pop">
          <Menu
            listId={listId}
            label={label ?? rest["aria-label"]}
            groups={groups}
            footer={footer}
            width={menuWidth}
            autoFocus
            onSelect={(item, at) => {
              onSelect?.(item, at);
              close();
            }}
            onClose={close}
          />
        </div>
      ) : null}
    </span>
  );
});
