import type { Alignment, Face, Point, Rect, Size } from "./types";

export const NO_CHANGE: Alignment = { scale: 1, x: 0, y: 0 };
const SMALLEST = 0.15;
const LARGEST = 2;

/** How to resize and move the villain picture so its mask sits exactly on the person's face. */
export function alignFaces(person: Face, villain: Face): Alignment | null {
  const scale = villain.height > 0 ? person.height / villain.height : 0;
  if (scale < SMALLEST || scale > LARGEST) return null;
  return { scale, x: person.centre.x - villain.centre.x * scale, y: person.centre.y - villain.centre.y * scale };
}

export function mixAlignments(from: Alignment, to: Alignment, share: number): Alignment {
  const mix = (a: number, b: number) => a + (b - a) * share;
  return { scale: mix(from.scale, to.scale), x: mix(from.x, to.x), y: mix(from.y, to.y) };
}

/** The face's share of the picture's height, and where its middle goes, once the picture closes in on the person. */
const FACE_SHARE = 0.4;
const FACE_AT = { x: 0.47, y: 0.42 };

const between = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), high);

/**
 * The part of the picture to use so the person fills it. Left small and low in a big room, the AI moves them to the
 * middle; filling the picture, they stay where they are. `within` is the most that can be shown.
 */
export function closeIn(person: Face, within: Rect): Rect {
  const height = Math.min(person.height / FACE_SHARE, within.height);
  const width = (height / within.height) * within.width;
  return {
    x: between(person.centre.x - width * FACE_AT.x, within.x, within.x + within.width - width),
    y: between(person.centre.y - height * FACE_AT.y, within.y, within.y + within.height - height),
    width,
    height,
  };
}

/** The same face, measured in a picture that was resized and then moved. */
export function moveFace(face: Face, { scale, x, y }: Alignment): Face {
  const place = (point: Point): Point => ({ x: x + point.x * scale, y: y + point.y * scale });
  return {
    ...face,
    centre: place(face.centre),
    bridge: place(face.bridge),
    eyes: [place(face.eyes[0]), place(face.eyes[1])],
    eyeWidths: [face.eyeWidths[0] * scale, face.eyeWidths[1] * scale],
    lips: [place(face.lips[0]), place(face.lips[1])],
    height: face.height * scale,
    upper: face.upper * scale,
  };
}

/** A face found in a close-up, measured in the whole picture instead. `part` is what the close-up shows of it. */
export function fromCloseUp(face: Face, part: Rect, size: Size): Face {
  const scale = part.width / size.width;
  return moveFace(face, { scale, x: part.x, y: part.y });
}

/** The largest middle part of a picture that has the wanted shape, so nothing is ever stretched. */
export function middleCrop(source: Size, wanted: Size): Rect {
  const scale = Math.min(source.width / wanted.width, source.height / wanted.height);
  const width = wanted.width * scale;
  const height = wanted.height * scale;
  return { x: (source.width - width) / 2, y: (source.height - height) / 2, width, height };
}
