export interface Point { x: number; y: number }

/** Top left, top right, bottom right, bottom left, in pixels. */
export type Quad = [Point, Point, Point, Point];

/** One hand's fingertips, in pixels. */
export interface HandTips { thumb: Point; index: Point }

export interface HandWindow {
  quad: Quad;
  /** Distance between the two hands as a share of the picture's width. */
  gap: number;
}

export interface Size { width: number; height: number }

export interface TimedFrame<T> { time: number; data: T }

export interface CapturedFrame { image: ImageBitmap; window: HandWindow | null }

/** A webcam frame with everything found in it. */
export interface StageFrame extends CapturedFrame { handsVisible: boolean; face: Face | null; arms: ImageBitmap | null }

export type DoomMessage =
  | { type: "configured" }
  | { type: "stats"; fps: number | null; billedSeconds: number | null }
  | { type: "error"; message: string }
  | { type: "ended" }
  | { type: "other" };

export interface DoomCallbacks {
  onVideo(stream: MediaStream): void;
  onLive(): void;
  onStats(stats: { fps: number | null; billedSeconds: number | null }): void;
  onEnd(reason: string | null): void;
}

export interface DoomSession {
  stop(): Promise<void>;
  /** Draws the villain again from how the person sits now. */
  redraw(picture: VillainPicture): void;
}

/** The villain drawn over a photo of the person: where the live AI starts from. */
export interface VillainPicture {
  url: string;
  prompt: string;
}

export type AngleVerdict = "same" | "waiting" | "redraw" | "stuck";

/** Both faces at the same moment. The villain's is null when his mask cannot be made out. */
export interface FacePair { person: Face; villain: Face | null }

export interface Rect extends Point, Size {}

/** A face or a mask, in pixels. */
export interface Face {
  centre: Point;
  height: number;
  /** Between the eyes. */
  bridge: Point;
  /** From the forehead to under the nose: unlike the height, it stays the same when the mouth opens. */
  upper: number;
  /** Degrees turned away from the camera: below 0 to the picture's left, above 0 to its right. */
  turn: number;
  /** Degrees tipped: below 0 looking down, above 0 looking up. */
  tip: number;
  /** Degrees leaned sideways: above 0 with the top of the head towards the picture's left. */
  roll: number;
  /** The middle of the eye on the picture's left, then of the one on its right. */
  eyes: Pair<Point>;
  /** Smaller for the eye that is turned away. */
  eyeWidths: Pair<number>;
  /** The corners of the mouth, the one on the picture's left first. */
  lips: Pair<Point>;
  /** How far the mouth is open and each eye is shut, from 0 to 1. Always 0 for a mask. */
  jaw: number;
  lids: Pair<number>;
}

export type Pair<T> = [T, T];

/** Resize by `scale`, then move by `x` and `y` pixels. */
export interface Alignment extends Point { scale: number }

/** Two layers, both the size of the picture: the character, see-through around it, and the place behind. */
export interface Scene { figure: HTMLCanvasElement; place: HTMLCanvasElement }

/** The villain drawn once over a photo of the person. */
export interface StillVillain extends Scene {
  canvas: HTMLCanvasElement;
  prompt: string;
  /** The person's face in the photo, and the mask in the villain's picture. */
  person: Face;
  mask: Face;
}

/** How the villain's picture is bent to follow the person. Angles are in radians, the rest in pixels. */
export interface PuppetPose {
  /** Puts the whole picture in place. */
  whole: Alignment;
  /** Between the mask's eyes, and his face's height, once the whole picture is in place. */
  bridge: Point;
  height: number;
  /** What the head does on top of that. */
  move: Point;
  growth: number;
  turn: number;
  tip: number;
  roll: number;
}

/** What the page sends to a finder in the background, and what comes back. */
export interface FinderQuestion { image: ImageBitmap; time: number }
export type FinderAnswer<T> = { kind: "ready" } | { kind: "failed"; reason: string } | { kind: "found"; found: T | null };

/** A photo of the person, with their face. */
export interface FacePhoto { photo: ImageBitmap; person: Face }

/** Each from 0 to 255. */
export interface Colour { red: number; green: number; blue: number }

/** Someone to turn into. */
export interface Character {
  id: string;
  name: string;
  /** What to draw, in words. */
  look: string;
  /** Where its picture is on this computer, if it has one. */
  picture: string | null;
}

/** What the person chose: words, and a picture to copy the costume from. */
export interface ChosenLook { look: string; picture: string | File | null }

export type Cover = "metal" | "fabric" | "skin";
