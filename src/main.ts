import { AngleKeeper } from "./angle-keeper";
import { loadArmFollower, loadFaceFollower, loadHandFollower } from "./background";
import { CharacterPicker } from "./character-picker";
import { FRAME_RATE, LINE_UP_EVERY_MS, MINIMUM_SECONDS, PICTURE, PICTURES_PER_TRY, PICTURE_PRICE, PICTURE_TRIES, PRICE_PER_SECOND, SCENE_PICTURES, SYNC_EVERY_MS, WEBCAM } from "./config";
import { startDoom } from "./doom-live";
import { costOf } from "./doom-messages";
import { explain } from "./explain";
import { type FindFace, loadFaceFinder } from "./face";
import { LIVE_READY, LIVE_VERDICTS, LOOKING, STILL_READY } from "./messages";
import { takeFacePhoto } from "./photo";
import { startRecording } from "./recorder";
import { Stage } from "./stage";
import type { AngleVerdict, DoomSession, StillVillain } from "./types";
import { drawVillain, forLive } from "./villain-picture";

function element<T extends HTMLElement>(id: string, kind: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof kind)) throw new Error(`Missing #${id}`);
  return found;
}

const canvas = element("picture", HTMLCanvasElement);
const webcam = element("webcam", HTMLVideoElement);
const doom = element("doom", HTMLVideoElement);
const cameraButton = element("camera", HTMLButtonElement);
const stillButton = element("still", HTMLButtonElement);
const liveButton = element("live", HTMLButtonElement);
const recordButton = element("record", HTMLButtonElement);
const spend = element("spend", HTMLSpanElement);
const status = element("status", HTMLParagraphElement);

let stage: Stage | null = null;
let camera: MediaStream | null = null;
let session: DoomSession | null = null;
let stopRecording: (() => void) | null = null;
let findFace: FindFace | null = null;
let angles = new AngleKeeper();
let lastVerdict: AngleVerdict | null = null;
let pictures = 0;
let liveCost = 0;

const characters = new CharacterPicker(
  element("character", HTMLSelectElement),
  element("prompt", HTMLTextAreaElement),
  element("own-picture", HTMLInputElement),
);

function say(message: string, problem = false): void {
  status.textContent = message;
  status.classList.toggle("problem", problem);
}

function showSpend(): void {
  spend.textContent = `$${(pictures * PICTURE_PRICE + liveCost).toFixed(2)} spent`;
}

/** Draws the villain over a photo of the person exactly as they are sitting now. */
async function pictureVillain(): Promise<StillVillain> {
  if (!stage || !findFace) throw new Error("The webcam is not on yet.");
  const source = stage;
  const find = findFace;
  const closeUp = async () => {
    // The live AI is already getting this close-up, so it must not move.
    if (!session) await source.aim(find);
    return source.closeUp();
  };
  const photo = await takeFacePhoto(closeUp, find, () => say(LOOKING));
  say("Got it. Drawing the character at your angle...");
  return drawVillain(photo, characters.chosen, find, () => {
    pictures++;
    showSpend();
  });
}

async function redraw(): Promise<void> {
  const current = session;
  try {
    const picture = await pictureVillain();
    if (!current || session !== current) return;
    stage?.useStill(picture);
    current.redraw(await forLive(picture));
  } catch (error) {
    console.error(error);
    say(`The character could not be drawn again: ${explain(error)}`, true);
  }
}

/** Only for the live AI: the drawn character stays as it was drawn. */
function keepLinedUp(): void {
  if (!stage || !findFace || !session) return;
  try {
    const faces = stage.lineUp(findFace);
    // Drawing the villain again would show in a recording, so that waits.
    if (!faces || stopRecording) return;
    const verdict = angles.check(faces.person, faces.villain, performance.now());
    if (verdict === "redraw") void redraw();
    if (verdict !== lastVerdict && verdict !== "waiting") {
      say(LIVE_VERDICTS[verdict], verdict === "stuck");
    }
    if (verdict !== "waiting") lastVerdict = verdict;
  } catch (error) {
    console.error("Lining up failed:", error);
  }
}

async function turnOnCamera(): Promise<void> {
  cameraButton.disabled = true;
  say("Starting the webcam and the hand finder...");
  try {
    camera = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: WEBCAM.width }, height: { ideal: WEBCAM.height }, frameRate: FRAME_RATE },
      audio: false,
    });
    webcam.srcObject = camera;
    await webcam.play();
    const [followHands, faceFinder, followFace, followArms] = await Promise.all([
      loadHandFollower(),
      loadFaceFinder(PICTURE),
      loadFaceFollower(),
      loadArmFollower(),
    ]);
    findFace = faceFinder;
    stage = new Stage(canvas, webcam, followHands, followFace, followArms);
    stage.run();
    setInterval(keepLinedUp, LINE_UP_EVERY_MS);
    setInterval(() => stage?.matchTiming(), SYNC_EVERY_MS);
    cameraButton.hidden = true;
    stillButton.disabled = false;
    liveButton.disabled = false;
    recordButton.disabled = false;
    say("Practice mode, free. Touch your fingertips together, then pull your hands apart.");
  } catch (error) {
    console.error(error);
    camera?.getTracks().forEach((track) => track.stop());
    camera = null;
    cameraButton.disabled = false;
    say(`The webcam did not start: ${explain(error)}`, true);
  }
}

/** Starts either version from a clean slate. False if there is no key to pay with. */
async function ready(): Promise<boolean> {
  const response = await fetch("/api/fal/status");
  if (!response.ok) throw new Error(`The local server answered ${response.status}`);
  const data: unknown = await response.json();
  if (!(typeof data === "object" && data !== null && "hasKey" in data && data.hasKey === true)) {
    say("No fal key yet. Add FAL_KEY=... to the .env file in this project's folder, then try again.", true);
    return false;
  }
  return true;
}

function setBusy(busy: boolean): void {
  stillButton.disabled = busy;
  liveButton.disabled = busy;
}

/** Draws the villain and puts him on the person. Free from here on, unless the live AI is started too. */
async function bringVillain(): Promise<StillVillain | null> {
  if (!stage || !(await ready())) return null;
  say("Looking at how you are sitting...");
  const picture = await pictureVillain();
  stage.useStill(picture);
  return picture;
}

async function bringStill(): Promise<void> {
  setBusy(true);
  try {
    if (await bringVillain()) say(STILL_READY);
  } catch (error) {
    console.error(error);
    say(`The character did not come: ${explain(error)}`, true);
  } finally {
    setBusy(false);
  }
}

function liveEnded(reason: string | null): void {
  // What was filmed so far is saved, because the view being recorded is about to go.
  if (stopRecording && session) finishRecording();
  session = null;
  stage?.useLive(null);
  doom.srcObject = null;
  recordButton.disabled = false;
  setBusy(false);
  liveButton.textContent = "Start live AI";
  say(reason ?? "Live AI is off, so nothing more is paid.", reason !== null);
}

async function toggleLive(): Promise<void> {
  if (session) {
    await session.stop();
    return;
  }
  if (!stage) return;
  setBusy(true);
  recordButton.disabled = true;
  try {
    const picture = await bringVillain();
    if (!picture) {
      setBusy(false);
      recordButton.disabled = false;
      return;
    }
    const start = await forLive(picture);
    say("The character is on you. Connecting the live AI too, so its arms and body move. This can take half a minute...");
    angles = new AngleKeeper();
    lastVerdict = null;
    const liveBefore = liveCost;
    session = startDoom(stage.send(), start, {
      onVideo: (stream) => {
        doom.srcObject = stream;
        doom.play().catch((error: unknown) => say(`The AI picture did not play: ${explain(error)}`, true));
        doom.requestVideoFrameCallback(() => {
          if (!session) return;
          stage?.useLive(doom);
          recordButton.disabled = false;
          say(LIVE_READY);
        });
      },
      onLive: () => say("Connected. The live picture takes about 20 seconds to appear. Try your window while you wait."),
      onStats: ({ billedSeconds }) => {
        if (billedSeconds === null) return;
        liveCost = liveBefore + costOf(billedSeconds);
        showSpend();
      },
      onEnd: liveEnded,
    });
    liveButton.textContent = "Stop live AI";
    liveButton.disabled = false;
  } catch (error) {
    console.error(error);
    liveEnded(`The live AI did not start: ${explain(error)}`);
  }
}

function finishRecording(): void {
  stopRecording?.();
  stopRecording = null;
  if (stage) stage.recordingSince = null;
  recordButton.disabled = false;
  recordButton.textContent = "Record";
  recordButton.classList.remove("recording");
  say("Saved to Downloads: the finished video, plus a plain webcam video as a spare.");
}

function toggleRecording(): void {
  if (stopRecording) {
    // The live view runs late, so it needs that long to reach the moment the person stopped.
    recordButton.disabled = true;
    say("Saving...");
    const current = stopRecording;
    setTimeout(() => {
      if (stopRecording === current) finishRecording();
    }, stage?.delay ?? 0);
    return;
  }
  if (!camera || !stage) return;
  try {
    const name = `character-window-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}`;
    stopRecording = startRecording(
      {
        [name]: canvas.captureStream(30),
        [`${name}-plain`]: camera,
        ...(doom.srcObject instanceof MediaStream ? { [`${name}-villain`]: doom.srcObject } : {}),
      },
      (message) => say(message, true),
    );
    stage.recordingSince = performance.now();
    recordButton.textContent = "Stop recording";
    recordButton.classList.add("recording");
    say("Recording. For the big finish, wait 11 seconds, then throw your hands apart fast.");
  } catch (error) {
    say(`Recording did not start: ${explain(error)}`, true);
  }
}

const pictureCost = (count: number) => `$${(PICTURE_PRICE * count).toFixed(2)}`;
const CHARACTER_PRICE = `${pictureCost(PICTURES_PER_TRY + SCENE_PICTURES)} to ${pictureCost(PICTURES_PER_TRY * PICTURE_TRIES + SCENE_PICTURES)}`;
cameraButton.addEventListener("click", () => void turnOnCamera());
stillButton.addEventListener("click", () => void bringStill());
stillButton.title = `${CHARACTER_PRICE} for the character, then free. Sends one photo of you to fal.`;
liveButton.addEventListener("click", () => void toggleLive());
recordButton.addEventListener("click", toggleRecording);
window.addEventListener("pagehide", () => void session?.stop());
liveButton.title = `${CHARACTER_PRICE} for the character, then about $${(PRICE_PER_SECOND * 60).toFixed(2)} a minute, at least $${(PRICE_PER_SECOND * MINIMUM_SECONDS).toFixed(3)} each time. Sends your webcam to fal.`;
