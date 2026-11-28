import type { KeyboardEvent } from "react";

/**
 * Enter and Space on a focused element that is not a button click it, as they
 * would a button. For rows that select on click.
 */
export function activateOnKey(event: KeyboardEvent<HTMLElement>): void {
  if ((event.key === "Enter" || event.key === " ") && event.target === event.currentTarget) {
    event.preventDefault();
    event.currentTarget.click();
  }
}
