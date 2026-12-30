import type { Size } from "./types";

export const ENDPOINT = "vast/eden-live-5b-video";
/** Draws the villain over a photo of the person, for the live AI to start from. */
export const PICTURE_ENDPOINT = "fal-ai/flux-2/klein/4b/edit";
/** Cuts the character out of its picture. */
export const CUT_OUT_ENDPOINT = "fal-ai/birefnet/v2";
export const PICTURE_PRICE = 0.01;
export const PICTURE_TRIES = 4;
/** Each try is a drawing, and a copy without the mask to measure. */
export const PICTURES_PER_TRY = 2;
/** The empty place and the cut-out, made once for each character. */
export const SCENE_PICTURES = 2;
export const PICTURE: Size = { width: 1280, height: 704 };
/** Asked of the webcam: more than the picture needs, so closing in on the person stays sharp. */
export const WEBCAM: Size = { width: 1920, height: 1080 };
export const FRAME_RATE = 24;

export const PRICE_PER_SECOND = 0.0035;
export const MINIMUM_SECONDS = 10;
/** The live AI switches itself off after this long, so it can't run up a bill unnoticed. */
export const SESSION_LIMIT_SECONDS = 180;

/** How often the villain is put back on the person's face, and how much of each correction is used. */
export const LINE_UP_EVERY_MS = 160;
export const LINE_UP_SHARE = 0.35;
/** How often the time between the person's and the villain's movements is measured. */
export const SYNC_EVERY_MS = 1000;

/** How late the live AI was in a real session. Used from his first frame, until it is measured. */
export const USUAL_LAG_MS = 1420;
/** Showing a webcam frame takes about this much longer than showing a villain frame. */
export const DRAWING_MS = 40;

export const MAX_DELAY_MS = 3000;
/** The big finish is off for the first seconds of a recording, so an early fast move can't set it off. */
export const FINISH_UNLOCK_MS = 11_000;
