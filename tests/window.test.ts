import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keyFrom } from "../server/fal-proxy";
import { isOwnPage } from "../server/http";
import { recordingName } from "../server/save-videos";
import { liveLook, promptFor, sameAngle } from "../src/angle";
import { AngleKeeper } from "../src/angle-keeper";
import { inTime } from "../src/background";
import { clearParts } from "../src/backdrop";
import { alignFaces, closeIn, fromCloseUp, middleCrop, moveFace } from "../src/alignment";
import { costOf, readMessage } from "../src/doom-messages";
import { CHARACTERS } from "../src/characters";
import { PICTURE } from "../src/config";
import { coverOf } from "../src/cover";
import { explain } from "../src/explain";
import { addressOf } from "../src/fal-picture";
import { Finish } from "../src/finish";
import { FrameBuffer } from "../src/frame-buffer";
import { fullQuad, mixQuads, windowFromHands } from "../src/geometry";
import { middleFace } from "../src/mask";
import { puppetPose } from "../src/puppet-pose";
import { SteadyFace } from "../src/steady";
import { takeFacePhoto } from "../src/photo";
import { measureLag, SteadyLag } from "../src/sync";
import type { Face, HandTips, HandWindow } from "../src/types";
import { metalLift, patches, shine } from "../src/villain-arms";
import { WindowTracker } from "../src/window-tracker";

const SIZE = { width: 1000, height: 500 };
const hand = (x: number, top: number, bottom: number): HandTips => ({ index: { x, y: top }, thumb: { x, y: bottom } });
const wide = (gap: number): HandWindow => ({ quad: fullQuad(SIZE), gap });

describe("windowFromHands", () => {
  const expected = [{ x: 200, y: 100 }, { x: 800, y: 150 }, { x: 800, y: 350 }, { x: 200, y: 300 }];
  it("puts a corner on each fingertip, whichever hand comes first", () => {
    const hands = [hand(200, 100, 300), hand(800, 150, 350)];
    expect(windowFromHands(hands, SIZE)?.quad).toEqual(expected);
    expect(windowFromHands([...hands].reverse(), SIZE)?.quad).toEqual(expected);
  });
  it("does not cross over when a hand is upside down", () => {
    expect(windowFromHands([hand(200, 300, 100), hand(800, 150, 350)], SIZE)?.quad).toEqual(expected);
  });
  it("is shut with one hand, no hands, or hands together", () => {
    expect(windowFromHands([], SIZE)).toBeNull();
    expect(windowFromHands([hand(200, 100, 300)], SIZE)).toBeNull();
    expect(windowFromHands([hand(480, 100, 300), hand(520, 100, 300)], SIZE)).toBeNull();
  });
});

describe("mixQuads", () => {
  it("ends exactly on the target", () => {
    expect(mixQuads(fullQuad({ width: 1, height: 1 }), fullQuad(SIZE), 1)).toEqual(fullQuad(SIZE));
  });
});

const faceAt = (turn: number, extra: Partial<Face> = {}): Face => ({
  centre: { x: 640, y: 352 }, height: 176, bridge: { x: 640, y: 320 }, upper: 100, turn, tip: 0, roll: 0,
  eyes: [{ x: 610, y: 325 }, { x: 670, y: 325 }], eyeWidths: [30, 30], lips: [{ x: 615, y: 390 }, { x: 665, y: 390 }], jaw: 0, lids: [0, 0], ...extra,
});

describe("angles", () => {
  it("tells the AI which way the person is turned", () => {
    expect(promptFor("A villain.", faceAt(-36))).toContain("35 degrees towards the left edge");
    expect(promptFor("A villain.", faceAt(-36))).toContain("more of the right side");
    expect(promptFor("A villain.", faceAt(42))).toContain("towards the right edge");
    expect(promptFor("A villain.", faceAt(3))).toContain("straight on");
  });
  it("mentions a mask only for a character who wears one", () => {
    expect(promptFor("A steel mask.", faceAt(-36))).toContain("nose of the mask");
    expect(promptFor("A vampire queen.", faceAt(-36))).not.toMatch(/mask/i);
  });
  it("stays inside the AI's limit of 2000 characters", () => {
    expect(promptFor("x".repeat(1200), faceAt(-42)).length).toBeLessThanOrEqual(2000);
  });
  it("takes a mask that cannot be found as turned, but only for someone who is turned", () => {
    expect(sameAngle(faceAt(-40), null)).toBe(true);
    expect(sameAngle(faceAt(0), null)).toBe(false);
  });
  it("draws again after a lasting mismatch, up to twice, and starts afresh once it matches", () => {
    const keeper = new AngleKeeper();
    expect(sameAngle(faceAt(-42), faceAt(-4))).toBe(false);
    const verdicts: string[] = [];
    for (let time = 0; time < 80_000; time += 500) verdicts.push(keeper.check(faceAt(-42), faceAt(-4), time));
    expect(verdicts.slice(0, 4)).toEqual(["waiting", "waiting", "waiting", "redraw"]);
    expect(verdicts.filter((verdict) => verdict === "redraw")).toHaveLength(2);
    expect(verdicts.at(-1)).toBe("stuck");
    expect(keeper.check(faceAt(-42), faceAt(-35), 81_000)).toBe("same");
  });
});

describe("lining up", () => {
  it("puts the mask on the face, at the face's size", () => {
    const person = faceAt(0, { centre: { x: 650, y: 451 }, height: 180 });
    const villain = faceAt(0, { centre: { x: 629, y: 220 }, height: 225 });
    const found = alignFaces(person, villain);
    expect(found?.scale).toBeCloseTo(0.8);
    expect(villain.centre.x * 0.8 + (found?.x ?? 0)).toBeCloseTo(650);
    expect(villain.centre.y * 0.8 + (found?.y ?? 0)).toBeCloseTo(451);
  });
  it("ignores absurd sizes", () => {
    const face = (height: number) => faceAt(0, { height });
    expect(alignFaces(face(180), face(20))).toBeNull();
    expect(alignFaces(face(180), face(0))).toBeNull();
  });
  it("measures a face from a close-up in the whole picture", () => {
    const face = fromCloseUp(faceAt(0), { x: 300, y: 200, width: 640, height: 352 }, { width: 1280, height: 704 });
    expect(face.bridge).toEqual({ x: 620, y: 360 });
    expect(face.upper).toBe(50);
  });
  it("closes in on someone sitting low, without leaving the webcam's picture", () => {
    const within = { x: 0, y: 0, width: 1280, height: 704 };
    const low = closeIn(faceAt(0, { centre: { x: 606, y: 475 }, height: 180 }), within);
    expect(low.height).toBeCloseTo(450);
    expect(low.width / low.height).toBeCloseTo(1280 / 704);
    expect(low.y + low.height).toBeCloseTo(704);
    expect(low.x).toBeGreaterThan(0);
    expect(closeIn(faceAt(0, { height: 600 }), within)).toEqual(within);
  });
  it("cuts the middle out of a taller or wider webcam", () => {
    expect(middleCrop({ width: 1000, height: 750 }, SIZE)).toEqual({ x: 0, y: 125, width: 1000, height: 500 });
    expect(middleCrop({ width: 1200, height: 500 }, SIZE)).toEqual({ x: 100, y: 0, width: 1000, height: 500 });
  });
});

describe("timing", () => {
  const moves = (time: number) => Math.max(0, Math.sin(time / 310) + Math.sin(time / 127) + Math.cos(time / 710));
  const record = (late: number, move: (time: number) => number) =>
    Array.from({ length: 200 }, (_, i) => ({ time: i * 42, data: move(i * 42 - late) }));
  it("measures how late the villain moves, whatever its size of movement", () => {
    for (const late of [0, 400, 1240]) {
      const lag = measureLag(record(0, moves), record(late, (time) => 3 * moves(time) + 50));
      expect(Math.abs((lag ?? 9999) - late)).toBeLessThanOrEqual(40);
    }
  });
  it("does not guess when nobody moves or there is too little to go on", () => {
    expect(measureLag(record(0, () => 5), record(0, () => 5))).toBeNull();
    expect(measureLag(record(0, moves).slice(0, 20), record(0, moves).slice(0, 20))).toBeNull();
    expect(measureLag([], [])).toBeNull();
  });
  it("shrugs off one wrong measurement", () => {
    const lag = new SteadyLag();
    for (const value of [500, 520, 500]) lag.add(value);
    expect(lag.add(2900)).toBeLessThanOrEqual(520);
  });
});

describe("WindowTracker", () => {
  it("bridges a short loss, then shuts", () => {
    const tracker = new WindowTracker();
    tracker.update(wide(0.5), true, 0);
    expect(tracker.update(null, false, 100)).not.toBeNull();
    expect(tracker.update(null, false, 250)).toBeNull();
  });
  it("follows a real move exactly but softens a shake", () => {
    const tracker = new WindowTracker();
    const moved = (by: number): HandWindow => ({ quad: windowFromHands([hand(200 + by, 100, 300), hand(800, 100, 300)], SIZE)!.quad, gap: 0.6 });
    tracker.update(moved(0), true, 0);
    const shaken = tracker.update(moved(5), true, 40)!.quad[0].x;
    expect(shaken).toBeGreaterThan(200);
    expect(shaken).toBeLessThan(205);
    expect(tracker.update(moved(100), true, 80)!.quad[0].x).toBe(300);
  });
  it("shuts at once when both hands are seen together", () => {
    const tracker = new WindowTracker();
    tracker.update(wide(0.5), true, 0);
    expect(tracker.update(null, true, 40)).toBeNull();
  });
});

describe("Finish", () => {
  it("bursts on a fast throw and shuts when the hands come together", () => {
    const finish = new Finish();
    finish.update(null, true, 0, true);
    expect(finish.update(wide(0.7), true, 300, true)).toBe(0);
    expect(finish.update(wide(0.7), true, 700, true)).toBe(1);
    expect(finish.update(null, false, 900, true)).toBe(1);
    expect(finish.update(null, true, 1000, true)).toBe(0);
  });
  it("bursts when thrown hands leave the picture before they look wide apart", () => {
    const finish = new Finish();
    finish.update(null, true, 0, true);
    finish.update(wide(0.4), true, 150, true);
    expect(finish.update(wide(0.4), false, 190, true)).toBe(0);
    finish.update(wide(0.4), false, 230, true);
    expect(finish.update(null, false, 600, true)).toBe(1);
  });
  it("does not burst when hands that were open for a while are taken away", () => {
    const finish = new Finish();
    finish.update(null, true, 0, true);
    for (let time = 100; time <= 900; time += 100) finish.update(wide(0.4), true, time, true);
    for (let time = 940; time <= 1600; time += 40) expect(finish.update(null, false, time, true)).toBe(0);
  });
  it("ignores a slow opening and a locked one", () => {
    const slow = new Finish();
    slow.update(null, true, 0, true);
    slow.update(wide(0.7), true, 900, true);
    expect(slow.update(wide(0.7), true, 1500, true)).toBe(0);
    const locked = new Finish();
    locked.update(null, true, 0, false);
    locked.update(wide(0.7), true, 300, false);
    expect(locked.update(wide(0.7), true, 1500, true)).toBe(0);
  });
});

describe("FrameBuffer", () => {
  it("shows the frame from `delay` ago and releases older ones", () => {
    const released: string[] = [];
    const frames = new FrameBuffer<string>((data) => released.push(data));
    expect(frames.at(0, 0)).toBeNull();
    for (const [time, data] of [[0, "a"], [40, "b"], [80, "c"]] as const) frames.add(time, data);
    expect(frames.at(100, 50)?.data).toBe("b");
    expect(released).toEqual(["a"]);
    expect(frames.at(100, 0)?.data).toBe("c");
    frames.clear();
    expect(released).toEqual(["a", "b", "c"]);
  });
});

describe("live AI messages", () => {
  it("reads stats, errors and the end", () => {
    expect(readMessage('{"type":"stats","generation_fps":25,"billable_units":12}')).toEqual({
      type: "stats", fps: 25, billedSeconds: 12,
    });
    expect(readMessage('{"type":"error","error":"busy"}')).toEqual({ type: "error", message: "busy" });
    expect(readMessage('{"type":"stream_exhausted"}')).toEqual({ type: "ended" });
  });
  it("survives nonsense", () => {
    for (const raw of ["nope", "null", "3", '{"type":"new"}', '{"type":"pong"}']) {
      expect(readMessage(raw)).toEqual({ type: "other" });
    }
  });
  it("charges at least ten seconds", () => {
    expect(costOf(1)).toBeCloseTo(0.035);
    expect(costOf(60)).toBeCloseTo(0.21);
  });
});

describe("errors", () => {
  it("gives fal's real reason instead of the vague title", () => {
    const fal = (detail: unknown) => Object.assign(new Error("Unprocessable Entity"), { body: { detail } });
    expect(explain(fal([{ type: "content_policy_violation", msg: "flagged" }]))).toContain("refused");
    expect(explain(fal([{ type: "missing", msg: "Field required" }]))).toBe("Field required");
    expect(explain(fal("Exhausted balance"))).toBe("Exhausted balance");
    expect(explain(fal([]))).toBe("Unprocessable Entity");
    expect(explain("odd")).toBe("odd");
  });
});

describe("saving", () => {
  it("only accepts this page's own recordings", () => {
    expect(recordingName("/character-window-2026-12-30-01-53-40-villain.mp4")).toBe("character-window-2026-12-30-01-53-40-villain.mp4");
    for (const url of [undefined, "/", "/../.zshrc", "/character-window-1/../x.mp4", "/other.mp4", "/character-window-1.sh"]) {
      expect(recordingName(url)).toBeNull();
    }
  });
});

describe("the key's guard", () => {
  it("reads the key with or without quotes", () => {
    expect(keyFrom("A=1\nFAL_KEY=abc:def\n")).toBe("abc:def");
    expect(keyFrom('export FAL_KEY="abc"')).toBe("abc");
    expect(keyFrom("FAL_KEY=\nB=2")).toBeUndefined();
  });
  it("only lets this page on this computer in", () => {
    const host = "localhost:5199";
    expect(isOwnPage({ host, origin: "http://localhost:5199" })).toBe(true);
    expect(isOwnPage({ host, "sec-fetch-site": "same-origin" })).toBe(true);
    expect(isOwnPage({ host, "sec-fetch-site": "cross-site" })).toBe(false);
    expect(isOwnPage({ host })).toBe(false);
    expect(isOwnPage({ host, origin: "https://evil.example", "sec-fetch-site": "same-origin" })).toBe(false);
    expect(isOwnPage({ host: "evil.example:5199", origin: "http://evil.example:5199" })).toBe(false);
    expect(isOwnPage({ origin: "http://localhost:5199" })).toBe(false);
  });
});

describe("the no-delay villain", () => {
  const mask = faceAt(-30, { bridge: { x: 600, y: 260 }, upper: 80, height: 140 });
  const start = faceAt(-20);
  /** Where the mask's bridge ends up on screen. */
  const landed = (now: Face) => {
    const { bridge, move } = puppetPose(mask, start, now);
    return { x: bridge.x + move.x, y: bridge.y + move.y };
  };

  it("puts a mask that was drawn in the wrong place and size onto the face", () => {
    const pose = puppetPose(mask, start, start);
    expect(landed(start)).toEqual({ x: 640, y: 320 });
    expect(pose.whole.scale * pose.growth).toBeCloseTo(1.25);
    expect(pose.turn).toBeCloseTo((10 * Math.PI) / 180);
  });
  it("moves only the head for a small move, and leaves the ruins alone", () => {
    const now = faceAt(-20, { bridge: { x: 670, y: 310 } });
    expect(puppetPose(mask, start, now).whole).toEqual(puppetPose(mask, start, start).whole);
    expect(landed(now).x).toBeCloseTo(670);
  });
  it("still reaches the face after a big move", () => {
    const now = faceAt(-20, { bridge: { x: 1000, y: 200 }, upper: 160 });
    const { whole, growth } = puppetPose(mask, start, now);
    expect(landed(now).x).toBeCloseTo(1000);
    expect(landed(now).y).toBeCloseTo(200);
    expect(whole.scale * growth).toBeCloseTo(2);
  });
  it("does not swing from side to side when the person turns", () => {
    const turns = [-60, -20, 0, 25, 60].map((turn) => puppetPose(mask, start, faceAt(turn)).turn);
    expect(new Set(turns).size).toBe(1);
  });
  it("makes the backdrop only from parts without the villain", () => {
    const { left, right } = clearParts(mask, { width: 1280, height: 704 });
    expect(left.x + left.width).toBeLessThan(mask.bridge.x - 0.9 * mask.height);
    expect(right.x).toBeGreaterThan(mask.bridge.x + 0.9 * mask.height);
    expect(right.x + right.width).toBe(1280);
  });
  it("never turns the flat picture further than looks right", () => {
    expect(puppetPose(mask, faceAt(80), faceAt(80)).turn).toBeCloseTo((28 * Math.PI) / 180);
  });
  it("finds the mask by the middle answer, and only with enough of them", () => {
    const answers = [...Array.from({ length: 6 }, () => faceAt(-30)), faceAt(70, { height: 900 })];
    expect(middleFace(answers)).toEqual(faceAt(-30));
    expect(middleFace(answers.slice(0, 3))).toBeNull();
  });
  it("keeps the last face while it is hidden, and calms small shakes", () => {
    const steady = new SteadyFace();
    expect(steady.update(null, 0)).toBeNull();
    steady.update(faceAt(0), 0);
    const shaken = steady.update(faceAt(0, { bridge: { x: 644, y: 320 } }), 40);
    expect(shaken?.bridge.x).toBeLessThan(642);
    expect(steady.update(null, 80)).toEqual(shaken);
  });
  it("starts again from the new place after the face was gone for a while", () => {
    const steady = new SteadyFace();
    steady.update(faceAt(0), 0);
    expect(steady.update(faceAt(0, { bridge: { x: 900, y: 320 } }), 2000)?.bridge.x).toBe(900);
  });
});

describe("the photo of the person", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const close = vi.fn();
  const picture: ImageBitmap = { width: 1280, height: 704, close };

  it("is taken at once when there is a face, whatever the hands do", async () => {
    const waiting = vi.fn();
    await expect(takeFacePhoto(() => Promise.resolve(picture), () => faceAt(0), waiting)).resolves.toEqual({ photo: picture, person: faceAt(0) });
    expect(waiting).not.toHaveBeenCalled();
  });
  it("waits for a face that is covered for a moment, and says so once", async () => {
    const waiting = vi.fn();
    let tries = 0;
    const photo = takeFacePhoto(() => Promise.resolve(picture), () => (++tries > 3 ? faceAt(0) : null), waiting);
    await vi.runAllTimersAsync();
    await expect(photo).resolves.toMatchObject({ person: faceAt(0) });
    expect(waiting).toHaveBeenCalledOnce();
  });
  it("stops without a face, before anything is paid for", async () => {
    const failed = expect(takeFacePhoto(() => Promise.resolve(picture), () => null, () => undefined)).rejects.toThrow("nothing was spent");
    await vi.runAllTimersAsync();
    await failed;
  });
});

describe("answers with a picture", () => {
  it("are read whether they hold a list or one picture", () => {
    expect(addressOf({ images: [{ url: "a" }] })).toBe("a");
    expect(addressOf({ image: { url: "b" } })).toBe("b");
    for (const wrong of [null, {}, { images: [] }, { image: { url: 1 } }]) expect(() => addressOf(wrong)).toThrow("no picture");
  });
});

describe("expressions", () => {
  it("open the mouth and shut the eyes quickly, but without a jump", () => {
    const steady = new SteadyFace();
    steady.update(faceAt(0), 0);
    const first = steady.update(faceAt(0, { jaw: 1, lids: [1, 0] }), 40);
    expect(first?.jaw).toBeGreaterThan(0.5);
    expect(first?.jaw).toBeLessThanOrEqual(1);
    expect(first?.lids[0]).toBeGreaterThan(0.5);
    expect(first?.lids[1]).toBe(0);
  });

  it("move with the face when it is measured in another picture", () => {
    const moved = moveFace(faceAt(0), { scale: 0.5, x: 100, y: 10 });
    expect(moved.eyes).toEqual([{ x: 405, y: 172.5 }, { x: 435, y: 172.5 }]);
    expect(moved.lips).toEqual([{ x: 407.5, y: 205 }, { x: 432.5, y: 205 }]);
  });
});

describe("hands in the drawing", () => {
  it("are left out, but the live AI is told to dress them", () => {
    const prompt = promptFor("A villain.", faceAt(0));
    expect(prompt).toContain("remove them");
    expect(liveLook(prompt)).not.toContain("remove them");
    expect(liveLook(prompt)).toContain("gloves");
  });
});

describe("villain arms", () => {
  it("are covered with what the character is described as wearing", () => {
    expect(Object.fromEntries(CHARACTERS.map(({ id, look }) => [id, coverOf(look)]))).toEqual({ "spider-hero": "fabric", doom: "metal" });
    expect(coverOf("A knight in armour")).toBe("metal");
    expect(coverOf("A vampire in a black velvet cape")).toBe("skin");
  });

  it("take their metal and cloth from inside the villain's picture, even with a big mask near the edge", () => {
    const mask = faceAt(0, { centre: { x: 90, y: 560 }, height: 300 });
    for (const { x, y, width, height } of [...patches(mask).chest, ...patches(mask).cloth]) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(PICTURE.width);
      expect(y + height).toBeLessThanOrEqual(PICTURE.height);
    }
  });

  it("take steel over a green cloak, rust or a shaded neck", () => {
    const steel = shine({ red: 130, green: 128, blue: 125 });
    expect(steel).toBeGreaterThan(shine({ red: 45, green: 75, blue: 50 }));
    expect(steel).toBeGreaterThan(shine({ red: 150, green: 90, blue: 50 }));
    expect(steel).toBeGreaterThan(shine({ red: 30, green: 25, blue: 22 }));
  });

  it("have metal of the same brightness whether his chest is in light or shade", () => {
    const grey = (light: number) => ({ red: light, green: light, blue: light });
    expect(40 * metalLift(grey(40))).toBeCloseTo(200 * metalLift(grey(200)));
    expect(metalLift(grey(0))).toBe(5);
  });

  it("are not waited for when they are slow, and the late cut-out is thrown away", async () => {
    vi.useFakeTimers();
    const cutOut = () => ({ width: 1, height: 1, close: vi.fn() });
    const quick = cutOut();
    await expect(inTime(Promise.resolve(quick), 45)).resolves.toBe(quick);
    const slow = cutOut();
    const answer = inTime(new Promise((resolve) => setTimeout(() => resolve(slow), 700)), 45);
    await vi.advanceTimersByTimeAsync(45);
    await expect(answer).resolves.toBeNull();
    await vi.advanceTimersByTimeAsync(700);
    expect(slow.close).toHaveBeenCalledOnce();
    expect(quick.close).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
