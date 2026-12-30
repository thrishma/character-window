import type { AngleVerdict } from "./types";

type Judged = Exclude<AngleVerdict, "waiting">;

export const LOOKING = "Looking for your face...";

export const STILL_READY = "The character is on you, with no delay. Ready to record.";

export const LIVE_READY =
  "Live and ready to record. With the live AI on, the picture runs about a second and a half behind you.";

export const LIVE_VERDICTS: Record<Judged, string> = {
  same: LIVE_READY,
  redraw: "You have turned, so the character is being drawn again at your new angle...",
  stuck: "The live AI is not keeping your angle. Stop it and start it again for a fresh picture.",
};
