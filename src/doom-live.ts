import { createFalClient } from "@fal-ai/client";
import { wma } from "@fal-ai/client/realtime";
import { ENDPOINT, SESSION_LIMIT_SECONDS } from "./config";
import { readMessage } from "./doom-messages";
import { explain } from "./explain";
import type { DoomCallbacks, DoomSession, VillainPicture } from "./types";

/** Sends the webcam to the live AI and gets the villain version back. This is the part that costs money. */
export function startDoom(camera: MediaStream, picture: VillainPicture, callbacks: DoomCallbacks): DoomSession {
  const fal = createFalClient({ proxyUrl: "/api/fal/proxy" });
  let ended = false;
  let limit: ReturnType<typeof setTimeout> | undefined;

  const end = async (reason: string | null): Promise<void> => {
    if (ended) return;
    ended = true;
    clearTimeout(limit);
    callbacks.onEnd(reason);
    try {
      await session.close();
    } catch (error) {
      console.error("Closing the live AI failed:", error);
    }
  };

  const session = fal.realtime.open(wma(ENDPOINT), {
    receive: ["video"],
    localStream: camera,
    onMedia: callbacks.onVideo,
    onData: (raw: string) => {
      const message = readMessage(raw);
      if (message.type === "configured") callbacks.onLive();
      else if (message.type === "stats") callbacks.onStats(message);
      else if (message.type === "error") void end(message.message);
      else if (message.type === "ended") void end("The live AI ended the session.");
    },
    onState: (state) => {
      if (state === "live") {
        limit = setTimeout(
          () => void end(`Stopped after ${SESSION_LIMIT_SECONDS / 60} minutes to save credit.`),
          SESSION_LIMIT_SECONDS * 1000,
        );
        session.send({ type: "configure", prompt: picture.prompt, image_url: picture.url, enable_prompt_expansion: false });
      } else if (state === "closed" || state === "failed") {
        void end(state === "failed" ? "The connection to the live AI failed." : null);
      }
    },
    onError: (error: unknown) => void end(explain(error)),
  });

  return {
    stop: () => end(null),
    redraw: (next) => session.send({ type: "reset", prompt: next.prompt, image_url: next.url }),
  };
}
