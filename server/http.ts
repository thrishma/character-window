import type { IncomingHttpHeaders, ServerResponse } from "node:http";

/**
 * Only this page, open on this computer, may spend the key or save files. Browsers leave `origin` out when a page
 * reads from its own server, and then say so in `sec-fetch-site`, which a page cannot fake.
 */
export function isOwnPage(headers: IncomingHttpHeaders): boolean {
  const { origin, host } = headers;
  if (!host) return false;
  try {
    if (!["localhost", "127.0.0.1"].includes(new URL(`http://${host}`).hostname)) return false;
    return origin === undefined ? headers["sec-fetch-site"] === "same-origin" : new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function json(response: ServerResponse, status: number, data: unknown): void {
  response.statusCode = status;
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify(data));
}
