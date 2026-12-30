import { closeIn, fromCloseUp, middleCrop } from "./alignment";
import { type Follow, inTime } from "./background";
import { DRAWING_MS, FRAME_RATE, PICTURE, USUAL_LAG_MS } from "./config";
import type { FindFace } from "./face";
import { FrameBuffer } from "./frame-buffer";
import { windowFromHands } from "./geometry";
import { LivePicture } from "./live-picture";
import { drawPractice } from "./practice";
import { Puppet } from "./puppet";
import { SteadyFace } from "./steady";
import { measureLag, MotionMeter, SteadyLag } from "./sync";
import type { Face, FacePair, HandTips, Rect, StageFrame, StillVillain } from "./types";
import { VillainArms } from "./villain-arms";
import { WindowTracker } from "./window-tracker";
import { pictureContext, WindowView } from "./window-view";

/** The arms get this long to be cut out of a frame, about what the hand finder takes, so nothing waits for them. */
const ARMS_MS = 45;
const EVERYTHING: Rect = { x: 0, y: 0, ...PICTURE };

/**
 * Draws the one picture that is both seen and saved. It shows the person now, with a drawn character following them.
 * With the live AI on, it shows them as late as the AI is, with its video in the window.
 */
export class Stage {
  /** How late the picture is, so the person matches the AI. */
  delay = 0;
  /** When recording began, or null. */
  recordingSince: number | null = null;
  private puppet: Puppet | null = null;
  private arms: VillainArms | null = null;
  private backdrop: HTMLCanvasElement | null = null;
  private live: { video: HTMLVideoElement; picture: LivePicture } | null = null;
  /** The part of the picture the AI gets: a close-up, which it does far better with than a small figure in a room. */
  private part = EVERYTHING;
  private sending = false;
  private lag = new SteadyLag();
  private readonly personMotion = new MotionMeter();
  private villainMotion = new MotionMeter();
  private lastTime = 0;
  private newestReady = 0;

  private readonly screen: WindowView;
  private readonly cut = pictureContext(document.createElement("canvas"));
  private readonly sent = pictureContext(document.createElement("canvas"));
  private readonly frames = new FrameBuffer<StageFrame>((frame) => {
    frame.image.close();
    frame.arms?.close();
  });
  private readonly tracker = new WindowTracker();
  private readonly steadyFace = new SteadyFace();

  constructor(
    screen: HTMLCanvasElement,
    private readonly webcam: HTMLVideoElement,
    private readonly followHands: Follow<HandTips[]>,
    private readonly followFace: Follow<Face>,
    private readonly followArms: Follow<ImageBitmap>,
  ) {
    this.screen = new WindowView(screen);
  }

  /** Shows a villain picture that follows the person's head, or practice with null. */
  useStill(villain: StillVillain | null): void {
    const next = villain && new Puppet({ ...villain, person: fromCloseUp(villain.person, this.part, PICTURE) });
    this.puppet?.close();
    this.puppet = next;
    this.arms = villain && new VillainArms(villain);
    this.backdrop = villain?.place ?? null;
  }

  /** Shows the live AI's video in the window, or the drawn character again with null. */
  useLive(video: HTMLVideoElement | null): void {
    this.live = video && this.backdrop ? { video, picture: new LivePicture(video, this.backdrop, this.part) } : null;
    this.delay = this.live ? USUAL_LAG_MS - DRAWING_MS : 0;
    this.lag = new SteadyLag();
    this.villainMotion = new MotionMeter();
    if (!video) this.sending = false;
    const measure = () => {
      if (!video || this.live?.video !== video) return;
      this.villainMotion.add(video, performance.now());
      video.requestVideoFrameCallback(measure);
    };
    video?.requestVideoFrameCallback(measure);
  }

  /** The close-up as a video for the live AI. */
  send(): MediaStream {
    this.sending = true;
    return this.sent.canvas.captureStream(FRAME_RATE);
  }

  /** Puts the live villain's mask on the face. Returns both faces, or null while there is no live video or face. */
  lineUp(findFace: FindFace): FacePair | null {
    const person = this.frames.newestShown?.data.face;
    return person && this.live ? { person, villain: this.live.picture.lineUp(person, findFace) } : null;
  }

  /** Shows the person exactly as late as the live villain, by matching their movements. */
  matchTiming(): void {
    if (!this.live) return;
    const lag = measureLag(this.personMotion.samples, this.villainMotion.samples);
    if (lag !== null) this.delay = Math.max(0, this.lag.add(lag) - DRAWING_MS);
  }

  /** Chooses the close-up from where the person sits. What is on screen does not change. */
  async aim(findFace: FindFace): Promise<void> {
    const whole = await createImageBitmap(this.cut.canvas);
    const seen = findFace(whole);
    whole.close();
    this.part = seen ? closeIn(seen, EVERYTHING) : EVERYTHING;
  }

  /** A photo of the close-up. */
  closeUp(): Promise<ImageBitmap> {
    const { x, y, width, height } = this.onWebcam(this.part);
    return createImageBitmap(this.webcam, x, y, width, height, {
      resizeWidth: PICTURE.width,
      resizeHeight: PICTURE.height,
      resizeQuality: "high",
    });
  }

  /** Where a part of the picture is in the webcam's own, sharper picture. */
  private onWebcam(part: Rect): Rect {
    const shown = middleCrop({ width: this.webcam.videoWidth, height: this.webcam.videoHeight }, PICTURE);
    const scale = shown.width / PICTURE.width;
    return { x: shown.x + part.x * scale, y: shown.y + part.y * scale, width: part.width * scale, height: part.height * scale };
  }

  run(): void {
    const capture = () => {
      this.capture().catch((error: unknown) => console.error("A webcam frame was skipped:", error));
      this.webcam.requestVideoFrameCallback(capture);
    };
    this.webcam.requestVideoFrameCallback(capture);
    const draw = () => {
      this.draw(performance.now());
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  private cutInto(target: CanvasRenderingContext2D, part: Rect): void {
    const { x, y, width, height } = this.onWebcam(part);
    target.drawImage(this.webcam, x, y, width, height, 0, 0, PICTURE.width, PICTURE.height);
  }

  private async capture(): Promise<void> {
    const time = Math.max(performance.now(), this.lastTime + 1);
    this.lastTime = time;
    this.cutInto(this.cut, EVERYTHING);
    if (this.sending) {
      this.cutInto(this.sent, this.part);
      this.personMotion.add(this.sent.canvas, time);
    }
    const copy = () => createImageBitmap(this.cut.canvas);
    const [image, hands, found, arms] = await Promise.all([
      copy(),
      copy().then((picture) => this.followHands(picture, time)),
      this.puppet ? copy().then((picture) => this.followFace(picture, time)) : null,
      this.arms && !this.live && this.screen.bursting ? inTime(copy().then((picture) => this.followArms(picture, time)), ARMS_MS) : null,
    ]);
    // A frame the finders skipped can be ready before the one in front of it. The late one is dropped.
    if (time < this.newestReady) {
      image.close();
      arms?.close();
      return;
    }
    this.newestReady = time;
    const handsVisible = hands?.length === 2;
    const window = this.tracker.update(windowFromHands(hands ?? [], PICTURE), handsVisible, time);
    const face = this.puppet && this.steadyFace.update(found, time);
    this.frames.add(time, { image, window, handsVisible, face, arms });
  }

  private draw(now: number): void {
    const { puppet, arms, live, recordingSince } = this;
    const frame = live ? this.frames.at(now, this.delay) : this.frames.newest;
    if (!frame) return;
    const { image, face } = frame.data;
    this.screen.paint(frame.time, frame.data, recordingSince, (ctx) => {
      if (live) return live.picture.draw(ctx);
      if (!puppet) return drawPractice(ctx, image, PICTURE, now);
      if (face) puppet.draw(face, now);
      ctx.drawImage(puppet.canvas, 0, 0);
      if (!this.screen.bursting) return arms?.clear();
      arms?.update(frame.data);
      arms?.drawSleeves(ctx);
      if (face) {
        puppet.draw(face, now, true);
        ctx.drawImage(puppet.canvas, 0, 0);
      }
      arms?.drawArms(ctx);
    });
  }
}
