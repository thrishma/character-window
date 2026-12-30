import { existsSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_PROXY_ROUTE, handleRequest } from "@fal-ai/server-proxy";
import type { Plugin } from "vite";
import { CUT_OUT_ENDPOINT, ENDPOINT, PICTURE_ENDPOINT } from "../src/config.ts";
import { isOwnPage, json } from "./http.ts";

const ENV_FILE = resolve(dirname(fileURLToPath(import.meta.url)), "..", ".env");

export function keyFrom(text: string): string | undefined {
  const value = text.match(/^\s*(?:export\s+)?FAL_KEY[ \t]*=[ \t]*(.*)$/m)?.[1]?.trim();
  return value?.replace(/^(["'])(.*)\1$/, "$2") || undefined;
}

/** Read every time, so a key added while the page is open works at once. */
function falKey(): string | undefined {
  if (process.env.FAL_KEY) return process.env.FAL_KEY;
  return existsSync(ENV_FILE) ? keyFrom(readFileSync(ENV_FILE, "utf8")) : undefined;
}

async function readBody(request: IncomingMessage): Promise<string> {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(Buffer.from(part as Uint8Array));
  return Buffer.concat(parts).toString("utf8");
}

async function forward(request: IncomingMessage, response: ServerResponse): Promise<void> {
  await handleRequest<void>(
    {
      id: "character-window",
      method: request.method ?? "GET",
      getHeaders: () => request.headers,
      getHeader: (name) => request.headers[name.toLowerCase()],
      sendHeader: (name, value) => void response.setHeader(name, value),
      getRequestBody: () => readBody(request),
      respondWith: (status, data) => json(response, status, data),
      sendResponse: async (upstream) => {
        response.statusCode = upstream.status;
        response.end(Buffer.from(await upstream.arrayBuffer()));
      },
    },
    {
      allowedEndpoints: [ENDPOINT, `${ENDPOINT}/**`, PICTURE_ENDPOINT, CUT_OUT_ENDPOINT],
      allowUnauthorizedRequests: false,
      isAuthenticated: async () => isOwnPage(request.headers),
      resolveFalAuth: async () => {
        const key = falKey();
        return key ? `Key ${key}` : undefined;
      },
    },
  );
}

/** Keeps the fal key on this computer's server: the page itself never sees it. */
export function falProxy(): Plugin {
  return {
    name: "fal-proxy",
    configureServer(server) {
      server.middlewares.use("/api/fal/status", (_request, response) => json(response, 200, { hasKey: Boolean(falKey()) }));
      server.middlewares.use(DEFAULT_PROXY_ROUTE, (request, response) => {
        forward(request, response).catch((error: unknown) => {
          console.error("Passing a request to fal failed:", error);
          if (!response.headersSent) json(response, 502, { error: "Could not reach fal." });
          else response.end();
        });
      });
    },
  };
}
