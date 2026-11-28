import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { cx } from "./cx.js";

interface SectionLabelOwn {
  meta?: ReactNode;
  link?: ReactNode;
  href?: string;
}
export type SectionLabelProps = SectionLabelOwn &
  Omit<HTMLAttributes<HTMLDivElement>, keyof SectionLabelOwn>;

/** An uppercase overline, optional mono meta, a hairline and an optional link at the end. */
export function SectionLabel({
  children,
  meta,
  link,
  href,
  className,
  ...rest
}: SectionLabelProps) {
  return (
    <div {...rest} className={cx("gt-section", className)}>
      <span className="gt-section-label">{children}</span>
      {meta != null ? <span className="gt-section-meta">{meta}</span> : null}
      <span className="gt-section-rule" />
      {link ? (
        <a className="gt-section-link" href={href || "#"}>
          {link}
        </a>
      ) : null}
    </div>
  );
}

interface PageHeaderOwn {
  crumb?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}
export type PageHeaderProps = PageHeaderOwn &
  Omit<HTMLAttributes<HTMLDivElement>, keyof PageHeaderOwn>;

/** The header every desktop page starts with: crumb, title, a one sentence subtitle, actions and a rule. */
export function PageHeader({
  crumb,
  title,
  subtitle,
  actions,
  className,
  ...rest
}: PageHeaderProps) {
  return (
    <div {...rest} className={cx("gt-header", className)}>
      <div className="gt-header-text">
        {crumb ? <span className="gt-header-crumb">{crumb}</span> : null}
        <h1 className="gt-header-title">{title}</h1>
        {subtitle ? <span className="gt-header-sub">{subtitle}</span> : null}
      </div>
      {actions ? <span className="gt-header-actions">{actions}</span> : null}
    </div>
  );
}

export type Treatment =
  | "default"
  | "flat"
  | "raised"
  | "blocked-attention"
  | "blocked-question"
  | "blocked-paused"
  | "crashed"
  | "scratch"
  | "hatched"
  | "dashed";

interface CardOwn {
  treatment?: Treatment;
}
export type CardProps = CardOwn & Omit<HTMLAttributes<HTMLDivElement>, keyof CardOwn>;

/** A card, with the treatment that says the state of what it holds. */
export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { treatment = "default", className, ...rest },
  ref,
) {
  return (
    <div
      {...rest}
      ref={ref}
      className={cx("gt-card", treatment !== "default" && `gt-card-${treatment}`, className)}
    />
  );
});

export interface KeyValueRow {
  k: ReactNode;
  v: ReactNode;
  note?: ReactNode;
}

interface KeyValuesOwn {
  rows: KeyValueRow[];
  keyWidth?: number;
}
export type KeyValuesProps = KeyValuesOwn &
  Omit<HTMLAttributes<HTMLDListElement>, keyof KeyValuesOwn>;

/** Facts about the selected thing, one per hairline row. */
export function KeyValues({ rows = [], keyWidth = 112, className, ...rest }: KeyValuesProps) {
  return (
    <dl {...rest} className={cx("gt-kv", className)}>
      {rows.map((row, index) => (
        <div key={index} className="gt-kv-row">
          <dt className="gt-kv-key" style={{ width: keyWidth }}>
            {row.k}
          </dt>
          <dd className="gt-kv-val">
            {row.v}
            {row.note ? <span className="gt-kv-note">{row.note}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

interface StatOwn {
  label?: ReactNode;
  value: ReactNode;
  caption?: ReactNode;
  /** `md` is a 26 px sans number, for totals such as spend. */
  size?: "lg" | "md";
}
export type StatProps = StatOwn & Omit<HTMLAttributes<HTMLDivElement>, keyof StatOwn>;

/** A labelled number with a caption beside it. Never invent a number to fill a stat row. */
export function Stat({
  label,
  value,
  caption,
  size = "lg",
  children,
  className,
  ...rest
}: StatProps) {
  return (
    <div {...rest} className={cx("gt-stat", size === "md" && "gt-stat-md", className)}>
      {label ? <span className="gt-stat-label">{label}</span> : null}
      <div className="gt-stat-line">
        <span className="gt-stat-num">{value}</span>
        {caption || children ? (
          <div className="gt-stat-cap">
            {caption}
            {children}
          </div>
        ) : null}
      </div>
    </div>
  );
}
