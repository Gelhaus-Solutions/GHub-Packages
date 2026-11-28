"use client";

import {
  useRef,
  type ChangeEventHandler,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Button } from "./button.js";
import { cx } from "./cx.js";
import { NoteField } from "./fields.js";
import { Icon } from "./icon.js";
import { nextIndex } from "./roving.js";
import { useControllable } from "./use-controllable.js";

export interface AnswerOption {
  title: ReactNode;
  /** What it costs or changes. Required in practice. */
  cost?: ReactNode;
}

type Selection = number | "none" | null;

interface AnswerOptionsOwn {
  options: AnswerOption[];
  selected?: Selection;
  onSelect?: (index: number | "none") => void;
  /** The "None of these" row. */
  none?: boolean;
  noneHint?: ReactNode;
  note?: boolean;
  notePlaceholder?: string;
  noteValue?: string;
  onNoteChange?: ChangeEventHandler<HTMLTextAreaElement>;
  submitLabel?: string;
  footnote?: ReactNode;
  /** `question` selects in violet, for decisions and person requests. */
  tone?: "accent" | "question";
  phone?: boolean;
  onSubmit?: () => void;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}
export type AnswerOptionsProps = AnswerOptionsOwn &
  Omit<HTMLAttributes<HTMLDivElement>, keyof AnswerOptionsOwn>;

/**
 * Numbered answers, each with what it costs, then None of these, a note and
 * the answer button. The answers are one radio group: one tab stop, arrow
 * keys choose.
 */
export function AnswerOptions({
  options = [],
  selected,
  onSelect,
  none = true,
  noneHint,
  note = true,
  notePlaceholder,
  noteValue,
  onNoteChange,
  submitLabel,
  footnote,
  tone = "accent",
  phone,
  onSubmit,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  ...rest
}: AnswerOptionsProps) {
  const [current, choose] = useControllable<Selection>(
    selected,
    onSelect as ((next: Selection) => void) | undefined,
    selected ?? null,
  );
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const keys: Array<number | "none"> = [
    ...options.map((_, index) => index),
    ...(none ? (["none"] as const) : []),
  ];
  const selectedAt = keys.findIndex((key) => key === current);
  const tabStop = selectedAt >= 0 ? selectedAt : 0;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, at: number): void {
    const next = nextIndex(event.key, at, keys.length, "both");
    const target = next === null ? undefined : keys[next];
    if (next === null || target === undefined) return;
    event.preventDefault();
    choose(target);
    buttons.current[next]?.focus();
  }

  const label =
    submitLabel ||
    (current == null || current === "none" ? "Answer" : `Answer with ${current + 1}`);

  return (
    <div
      {...rest}
      className={cx(
        "gt-answers",
        tone === "question" && "gt-answers-question",
        phone && "gt-answers-phone",
        className,
      )}
    >
      <div
        className="gt-answers-list"
        role="radiogroup"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
      >
        {options.map((option, index) => (
          <button
            key={index}
            ref={(node) => {
              buttons.current[index] = node;
            }}
            type="button"
            role="radio"
            className="gt-answer"
            aria-checked={current === index}
            tabIndex={index === tabStop ? 0 : -1}
            onClick={() => choose(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            <span className="gt-answer-num">{index + 1}</span>
            <span className="gt-answer-body">
              <span className="gt-answer-title">{option.title}</span>
              {option.cost ? <span className="gt-answer-cost">{option.cost}</span> : null}
            </span>
          </button>
        ))}
        {none ? (
          <button
            ref={(node) => {
              buttons.current[options.length] = node;
            }}
            type="button"
            role="radio"
            className="gt-answer gt-answer-none"
            aria-checked={current === "none"}
            tabIndex={options.length === tabStop ? 0 : -1}
            onClick={() => choose("none")}
            onKeyDown={(event) => onKeyDown(event, options.length)}
          >
            <span className="gt-answer-num">
              <Icon
                name="close"
                size={phone ? 11 : 10}
                strokeWidth={2}
                color="var(--text-secondary)"
              />
            </span>
            <span className="gt-answer-body">
              <span className="gt-answer-title">None of these</span>
              {noneHint && !phone ? <span className="gt-answer-cost">{noneHint}</span> : null}
            </span>
          </button>
        ) : null}
      </div>
      {note ? (
        <NoteField
          phone={phone}
          placeholder={notePlaceholder || (phone ? "Add a note" : undefined)}
          value={noteValue}
          onChange={onNoteChange}
        />
      ) : null}
      <div className="gt-answers-foot">
        <Button
          variant={phone && tone === "question" ? "question" : "primary"}
          size={phone ? "phone" : "md"}
          block={phone}
          onClick={onSubmit}
        >
          {label}
        </Button>
        {footnote && !phone ? <span className="gt-answers-foot-note">{footnote}</span> : null}
      </div>
    </div>
  );
}
