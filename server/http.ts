import { timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const NOINDEX = "noindex, nofollow";
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Reject requests for unknown hosts and, when `requireUser` is set, requests the proxy's login did
 * not sign in as one of its comma-separated users. With `edgeSecret` (production) every request must also carry the
 * secret the proxy adds; without it (development) loopback host names are trusted.
 */
export function guard(req: IncomingMessage, opts: { allowedHosts: Set<string>; requireUser?: string | undefined; edgeSecret?: string | undefined }): void {
  const host = (req.headers.host ?? "").replace(/:\d+$/, "");
  if (!opts.allowedHosts.has(host)) throw new HttpError(403, "host not allowed");
  if (opts.edgeSecret) {
    // Production: other processes on the proxy's host can reach the tunnel endpoint and send any
    // Host. The proxy adds this secret after its login, so every request must carry it, whatever the Host.
    if (!same(req.headers["x-edge-secret"], opts.edgeSecret)) throw new HttpError(403, "not from the edge");
  } else if (LOOPBACK.has(host)) return; // Development on loopback TCP.
  if (opts.requireUser && !allowedUser(req.headers["remote-user"], opts.requireUser)) throw new HttpError(403, "user not allowed");
}

function allowedUser(got: string | string[] | undefined, list: string): boolean {
  return typeof got === "string" && got !== "" && list.split(",").map((u) => u.trim()).includes(got);
}

function same(got: string | string[] | undefined, want: string): boolean {
  const a = Buffer.from(typeof got === "string" ? got : "");
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": NOINDEX });
  res.end(JSON.stringify(body));
}

export async function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, "request too large");
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

const jsonBodies = new WeakMap<IncomingMessage, unknown>();
export async function readJson(req: IncomingMessage): Promise<any> {
  if (jsonBodies.has(req)) return jsonBodies.get(req);
  const raw = (await readBody(req, 1_000_000)).toString();
  try {
    const body = JSON.parse(raw || "{}");
    jsonBodies.set(req, body);
    return body;
  } catch {
    throw new HttpError(400, "invalid JSON");
  }
}

export type Handler = (req: IncomingMessage, res: ServerResponse, ctx: { url: URL; params: Record<string, string> }) => unknown;

type Route = { method: string; parts: string[]; handler: Handler };
export function createRouter() {
  const routes: Route[] = [];

  /** Register a route. Path segments starting with `:` capture a parameter. */
  function route(method: string, path: string, handler: Handler): void {
    routes.push({ method, parts: path.split("/"), handler });
  }

  function match(method: string, path: string): { handler: Handler; params: Record<string, string> } | undefined {
    const parts = path.split("/");
    for (const r of routes) {
      if (r.method !== method || r.parts.length !== parts.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      for (let i = 0; i < parts.length; i++) {
        const want = r.parts[i]!;
        const got = parts[i]!;
        if (want.startsWith(":")) params[want.slice(1)] = decodeURIComponent(got);
        else if (want !== got) {
          ok = false;
          break;
        }
      }
      if (ok) return { handler: r.handler, params };
    }
    return undefined;
  }

  return { route, match, inventory: () => routes.map(r => ({ method: r.method, path: r.parts.join("/") })) };
}
export const { route, match } = createRouter();

export function fail(res: ServerResponse, e: unknown): void {
  if (res.headersSent) {
    res.end();
    return;
  }
  const status = e instanceof HttpError ? e.status : typeof (e as any)?.status === "number" ? (e as any).status : 500;
  if (status === 500) console.error(e);
  send(res, status, { error: e instanceof Error ? e.message : String(e) });
}
