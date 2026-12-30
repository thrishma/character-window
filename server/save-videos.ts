import { createWriteStream } from "node:fs";
import type { IncomingMessage } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import type { Plugin } from "vite";
import { isOwnPage, json } from "./http.ts";

/** The file name in a save request, or null unless it is one of this page's own recordings. */
export const recordingName = (url: string | undefined): string | null =>
  url?.match(/^\/(character-window-[0-9-]+(?:-plain|-villain)?\.(?:mp4|webm))$/)?.[1] ?? null;

async function save(request: IncomingMessage, name: string): Promise<void> {
  // "wx" refuses to write over a file that is already there.
  await pipeline(request, createWriteStream(join(homedir(), "Downloads", name), { flags: "wx" }));
}

/** Writes recordings to Downloads. */
export function saveVideos(): Plugin {
  return {
    name: "save-videos",
    configureServer(server) {
      server.middlewares.use("/api/save", (request, response) => {
        const name = recordingName(request.url);
        if (request.method !== "POST" || !name) return json(response, 400, { error: "Not a recording." });
        if (!isOwnPage(request.headers)) return json(response, 401, { error: "Not allowed." });
        save(request, name).then(
          () => json(response, 200, { saved: name }),
          (error: unknown) => {
            console.error(`Saving ${name} failed:`, error);
            json(response, 500, { error: "Could not save the video." });
          },
        );
      });
    },
  };
}
