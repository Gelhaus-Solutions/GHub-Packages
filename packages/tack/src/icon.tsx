import { forwardRef, type SVGProps } from "react";
import { cx } from "./cx.js";
import { ICON_PATHS } from "./icon-paths.js";
import { toneColor, type Tone } from "./tone.js";

/** Names of the hand drawn 16 px icons. */
export type IconName = keyof typeof ICON_PATHS;

/** Every icon name, in the order the set is drawn. */
export const iconNames = Object.keys(ICON_PATHS) as IconName[];

interface IconOwn {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  /** A tone name or a CSS var() string. Without it the icon takes the parent's `color`. */
  color?: Tone;
  /** Gives the icon an accessible name. Without it the icon is hidden from assistive technology. */
  title?: string;
}

export type IconProps = IconOwn &
  Omit<SVGProps<SVGSVGElement>, keyof IconOwn | "children" | "dangerouslySetInnerHTML">;

/** One of the hand drawn icons, stroked in currentColor. */
export const Icon = forwardRef<SVGSVGElement, IconProps>(function Icon(
  { name, size = 16, strokeWidth = 1.8, color, title, className, style, ...rest },
  ref,
) {
  const markup: string | undefined = ICON_PATHS[name];
  if (markup === undefined) return null;
  return (
    <svg
      {...rest}
      ref={ref}
      className={cx("gt-icon", className)}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={color ? { color: toneColor(color), ...style } : style}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
});
