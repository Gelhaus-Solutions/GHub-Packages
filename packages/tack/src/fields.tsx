import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { Kbd } from "./button.js";
import { cx } from "./cx.js";
import { Icon } from "./icon.js";

interface SearchFieldOwn {
  /** Says what is searched: "Find an entry", "Jump to a project". It also names the field. */
  placeholder?: string;
  kbd?: string;
  /** `rail` is the rail's jump field with its hint. */
  variant?: "default" | "rail";
}
export type SearchFieldProps = SearchFieldOwn &
  Omit<InputHTMLAttributes<HTMLInputElement>, keyof SearchFieldOwn | "type" | "size">;

/** A search field. The ref and every input attribute go to the input. */
export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  { placeholder = "Search", kbd, variant = "default", className, "aria-label": ariaLabel, ...rest },
  ref,
) {
  return (
    <label className={cx("gt-search", variant === "rail" && "gt-search-rail", className)}>
      <Icon name="search" size={variant === "rail" ? 13 : 12} />
      <input
        {...rest}
        ref={ref}
        type="search"
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
      />
      {kbd ? <Kbd>{kbd}</Kbd> : null}
    </label>
  );
});

interface NoteFieldOwn {
  placeholder?: string;
  /** The 48 px phone version. */
  phone?: boolean;
  rows?: number;
  label?: ReactNode;
  help?: ReactNode;
}
export type NoteFieldProps = NoteFieldOwn &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, keyof NoteFieldOwn>;

/** A text box for a note, or for an own answer when none of the options fits. */
export const NoteField = forwardRef<HTMLTextAreaElement, NoteFieldProps>(function NoteField(
  {
    placeholder = "Add a note, or write your own answer",
    phone,
    rows = 2,
    label,
    help,
    className,
    id,
    "aria-label": ariaLabel,
    ...rest
  },
  ref,
) {
  const base = useId();
  const fieldId = id ?? `${base}-field`;
  const helpId = `${base}-help`;
  const field = (
    <textarea
      {...rest}
      ref={ref}
      id={fieldId}
      className={cx("gt-note", phone && "gt-note-phone", !label && !help && className)}
      rows={rows}
      placeholder={placeholder}
      aria-label={ariaLabel ?? (label ? undefined : placeholder)}
      aria-describedby={help ? helpId : rest["aria-describedby"]}
    />
  );
  if (!label && !help) return field;
  return (
    <div className={cx("gt-field", className)}>
      {label ? (
        <label htmlFor={fieldId} className="gt-field-label">
          {label}
        </label>
      ) : null}
      {field}
      {help ? (
        <span id={helpId} className="gt-field-help">
          {help}
        </span>
      ) : null}
    </div>
  );
});
