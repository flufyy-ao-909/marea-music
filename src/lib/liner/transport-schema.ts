import { z } from "zod";

// Never accept a URL, arbitrary headers, or Liner operations outside this list.
// Each entry mirrors a call the official desktop client makes (tryliner/desktop
// src/shared/api/api.ts). `auth: true` means the caller's own Liner token is required.
const SEG = "[A-Za-z0-9_.~%-]{1,200}";
const COLLECTION = "(albums|artists|playlists)";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
interface Allowed {
  methods: Method[];
  path: RegExp;
  auth: boolean;
  query?: boolean;
}

const rx = (p: string) => new RegExp(`^${p}$`);

export const LINER_ROUTES: Allowed[] = [
  { methods: ["POST"], path: rx("/v1/auth/(challenge|login|register|refresh)"), auth: false },
  { methods: ["GET"], path: rx("/v1/auth/username-available"), auth: false, query: true },
  { methods: ["POST"], path: rx("/v1/auth/logout"), auth: true },
  { methods: ["GET"], path: rx("/v1/me"), auth: true },
  { methods: ["GET"], path: rx("/v1/me/recommendations/daily-mixes"), auth: true },
  { methods: ["GET"], path: rx("/v1/me/history"), auth: true, query: true },
  { methods: ["GET", "POST"], path: rx("/v1/me/playlists"), auth: true },
  { methods: ["GET", "PATCH", "DELETE"], path: rx(`/v1/me/playlists/${SEG}`), auth: true, query: true },
  { methods: ["POST"], path: rx(`/v1/me/playlists/${SEG}/tracks/${SEG}`), auth: true },
  { methods: ["DELETE"], path: rx(`/v1/me/playlists/${SEG}/items/${SEG}`), auth: true },
  { methods: ["POST"], path: rx(`/v1/me/playlists/${SEG}/items/${SEG}/move`), auth: true },
  { methods: ["GET"], path: rx("/v1/me/library/tracks"), auth: true, query: true },
  { methods: ["PUT", "DELETE"], path: rx(`/v1/me/library/tracks/${SEG}`), auth: true },
  { methods: ["GET"], path: rx(`/v1/me/library/${COLLECTION}`), auth: true },
  { methods: ["PUT", "DELETE"], path: rx(`/v1/me/library/${COLLECTION}/${SEG}`), auth: true },
  { methods: ["POST"], path: rx("/v1/me/playback/events"), auth: true },
  { methods: ["POST"], path: rx(`/v1/tracks/${SEG}/playback`), auth: true },
  { methods: ["GET"], path: rx("/v1/me/lyrics/search"), auth: true, query: true },
  { methods: ["GET"], path: rx("/v1/explore/(popular|popular/albums|most-saved)"), auth: false, query: true },
];

const QUERY = /^[A-Za-z0-9_.~%=&+-]{0,1024}$/;

export function matchLinerRoute(method: string, fullPath: string): Allowed | null {
  const [path = "", query, extra] = fullPath.split("?");
  if (extra !== undefined || path.includes("..") || path.includes("//")) return null;
  const route = LINER_ROUTES.find(
    (r) => r.methods.includes(method as Method) && r.path.test(path),
  );
  if (!route) return null;
  if (query !== undefined && (!route.query || !QUERY.test(query))) return null;
  return route;
}

export const linerTransportSchema = z
  .object({
    method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
    path: z.string().min(1).max(1500),
    body: z.string().max(262_144).nullable(),
    token: z.string().min(1).max(8192).optional(),
    signature: z.string().min(1).max(1024),
    timestamp: z.string().regex(/^\d{10,12}$/),
    nonce: z.string().regex(/^[a-f0-9]{16}$/),
    platform: z.enum(["windows", "macos", "linux", "desktop"]),
  })
  .strict()
  .superRefine((data, ctx) => {
    const route = matchLinerRoute(data.method, data.path);
    if (!route) {
      ctx.addIssue({ code: "custom", message: "Liner operation not allowed", path: ["path"] });
      return;
    }
    if (route.auth && !data.token) {
      ctx.addIssue({ code: "custom", message: "Liner session required", path: ["token"] });
    }
    if (data.method === "GET" && data.body !== null) {
      ctx.addIssue({ code: "custom", message: "Unexpected request body", path: ["body"] });
    }
  });

export type LinerTransportInput = z.infer<typeof linerTransportSchema>;
