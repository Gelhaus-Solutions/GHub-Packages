export type MeterState = "ok" | "warn" | "critical";

/** meter-ok below the first threshold, meter-warn from it, meter-critical from the second. */
export function meterState(
  value: number,
  thresholds: readonly [number, number] = [60, 80],
): MeterState {
  return value >= thresholds[1] ? "critical" : value >= thresholds[0] ? "warn" : "ok";
}
