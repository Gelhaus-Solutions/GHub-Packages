import { useId, type HTMLAttributes, type ReactNode } from "react";
import { Pill } from "./badges.js";
import { Button } from "./button.js";
import { cx } from "./cx.js";
import { Icon } from "./icon.js";

interface SourceChipOwn {
  /** "built in" or the name of a layer. Without it the value is set at the layer being edited. */
  layer?: string;
}
export type SourceChipProps = SourceChipOwn &
  Omit<HTMLAttributes<HTMLSpanElement>, keyof SourceChipOwn>;

/** Where a layered value comes from: set here, built in, or from a layer. */
export function SourceChip({ layer, ...rest }: SourceChipProps) {
  return layer ? (
    <Pill {...rest}>{layer === "built in" ? "built in" : `from ${layer}`}</Pill>
  ) : (
    <Pill {...rest} tone="accent">
      set here
    </Pill>
  );
}

interface SettingRowOwn {
  label: ReactNode;
  help?: ReactNode;
  control?: ReactNode;
  from?: string;
  /** A setting settled for good: a lock, the label, a line and "a ruling", with no control. */
  ruling?: boolean;
}
export type SettingRowProps = SettingRowOwn &
  Omit<HTMLAttributes<HTMLDivElement>, keyof SettingRowOwn>;

/** A layered settings row that ends in its source chip, or a ruling with no control. */
export function SettingRow({
  label,
  help,
  control,
  from,
  ruling,
  className,
  ...rest
}: SettingRowProps) {
  const base = useId();
  const labelId = `${base}-label`;
  const helpId = `${base}-help`;
  if (ruling) {
    return (
      <div {...rest} className={cx("gt-setting", "gt-setting-ruling", className)}>
        <span className="gt-setting-label">
          <Icon name="lock" size={12} />
          {label}
        </span>
        <span className="gt-setting-line" />
        <span className="gt-kv-note">a ruling</span>
      </div>
    );
  }
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      aria-describedby={help ? helpId : undefined}
      {...rest}
      className={cx("gt-setting", className)}
    >
      <span className="gt-setting-text">
        <span id={labelId} className="gt-setting-label">
          {label}
        </span>
        {help ? (
          <span id={helpId} className="gt-setting-help">
            {help}
          </span>
        ) : null}
      </span>
      {control ? <span className="gt-setting-control">{control}</span> : null}
      <SourceChip layer={from} />
    </div>
  );
}

interface SaveBarOwn {
  changes?: number;
  conflict?: boolean;
  onDiscard?: () => void;
  onSave?: () => void;
  onLoadTheirs?: () => void;
  onSaveMine?: () => void;
}
export type SaveBarProps = SaveBarOwn & Omit<HTMLAttributes<HTMLDivElement>, keyof SaveBarOwn>;

/** Unsaved changes on a layered settings page, and the version conflict. */
export function SaveBar({
  changes = 1,
  conflict,
  onDiscard,
  onSave,
  onLoadTheirs,
  onSaveMine,
  className,
  ...rest
}: SaveBarProps) {
  if (conflict) {
    return (
      <div {...rest} className={cx("gt-savebar", "gt-savebar-conflict", className)} role="alert">
        <Icon name="warning" size={14} color="attention" />
        <span className="gt-savebar-text">
          Someone saved these settings after you opened the page.
          <span className="gt-savebar-sub">
            Your {changes} changes are kept here. Load theirs to compare, then save again.
          </span>
        </span>
        <Button variant="strong" onClick={onLoadTheirs}>
          Load their version
        </Button>
        <Button onClick={onSaveMine}>Save mine over theirs</Button>
      </div>
    );
  }
  return (
    <div {...rest} className={cx("gt-savebar", className)}>
      <span className="gt-savebar-text">
        {changes} {changes === 1 ? "change" : "changes"}, not saved
      </span>
      <Button onClick={onDiscard}>Discard</Button>
      <Button variant="primary" onClick={onSave}>
        Save
      </Button>
    </div>
  );
}
