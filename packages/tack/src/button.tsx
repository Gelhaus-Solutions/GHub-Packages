import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes } from "react";
import { cx } from "./cx.js";
import { Icon, type IconName } from "./icon.js";

export type KbdProps = HTMLAttributes<HTMLSpanElement>;

/** A keyboard hint in mono, such as ⌘K or J. */
export function Kbd({ className, ...rest }: KbdProps) {
  return <span {...rest} className={cx("gt-kbd", className)} />;
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "strong" | "danger" | "attention" | "question" | "link";
  size?: "md" | "sm" | "phone";
  icon?: IconName;
  kbd?: string;
  block?: boolean;
}

/** Verb first, sentence case. One primary per view. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "secondary",
    size = "md",
    icon,
    kbd,
    block,
    children,
    className,
    type = "button",
    ...rest
  },
  ref,
) {
  return (
    <button
      {...rest}
      ref={ref}
      type={type}
      className={cx(
        "gt-btn",
        variant !== "secondary" && `gt-btn-${variant}`,
        size !== "md" && `gt-btn-${size}`,
        block && "gt-btn-block",
        className,
      )}
    >
      {icon ? <Icon name={icon} size={size === "phone" ? 16 : 12} strokeWidth={2} /> : null}
      {children}
      {kbd ? <Kbd>{kbd}</Kbd> : null}
    </button>
  );
});
