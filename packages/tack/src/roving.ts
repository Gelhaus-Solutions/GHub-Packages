export type Axis = "horizontal" | "vertical" | "both";

/**
 * The index an arrow, Home or End key moves to, or `null` for any other key.
 * `from` is the current index, or -1 when nothing is current.
 */
export function nextIndex(
  key: string,
  from: number,
  count: number,
  axis: Axis,
  wrap = true,
): number | null {
  if (count <= 0) return null;
  const forward =
    (axis !== "vertical" && key === "ArrowRight") || (axis !== "horizontal" && key === "ArrowDown");
  const backward =
    (axis !== "vertical" && key === "ArrowLeft") || (axis !== "horizontal" && key === "ArrowUp");
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (forward) {
    if (from < 0) return 0;
    return wrap ? (from + 1) % count : Math.min(from + 1, count - 1);
  }
  if (backward) {
    if (from < 0) return count - 1;
    return wrap ? (from - 1 + count) % count : Math.max(from - 1, 0);
  }
  return null;
}
