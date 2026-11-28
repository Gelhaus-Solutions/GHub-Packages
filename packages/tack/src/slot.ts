import { createElement, type ComponentType, type ReactNode } from "react";

/** A slot that takes an element or a component to draw, such as a brand mark. */
export type Slot = ReactNode | ComponentType;

/** Draws a slot: a component is created, anything else is returned as it is. */
export function renderSlot(slot: Slot | undefined): ReactNode {
  if (typeof slot === "function") return createElement(slot);
  return slot ?? null;
}
