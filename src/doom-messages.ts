import { MINIMUM_SECONDS, PRICE_PER_SECOND } from "./config";
import type { DoomMessage } from "./types";

const numberOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export function readMessage(raw: string): DoomMessage {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    console.warn("The live AI sent something unreadable:", raw.slice(0, 200));
    return { type: "other" };
  }
  if (typeof data !== "object" || data === null) return { type: "other" };
  const message = data as Record<string, unknown>;
  switch (message.type) {
    case "configured":
      return { type: "configured" };
    case "stats":
      return {
        type: "stats",
        fps: numberOrNull(message.generation_fps),
        billedSeconds: numberOrNull(message.billable_units),
      };
    case "error":
      return { type: "error", message: typeof message.error === "string" ? message.error : "Unknown error" };
    case "stream_exhausted":
      return { type: "ended" };
    default:
      return { type: "other" };
  }
}

export const costOf = (seconds: number): number => Math.max(seconds, MINIMUM_SECONDS) * PRICE_PER_SECOND;
