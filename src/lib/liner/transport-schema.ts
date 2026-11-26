import { z } from "zod";

// Never accept a URL, arbitrary headers, or operations outside this list.
// Marea only needs the public charts on this host during the catalog transition;
// no Liner account, library, playback or lyrics endpoint is reachable.
const QUERY = /^[A-Za-z0-9_.~%=&+-]{0,1024}$/;

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
interface Allowed {
  methods: Method[];
  path: RegExp;
  query?: boolean;
}

const rx = (p: string) => new RegExp(`^${p}$`);

export const PUBLIC_CATALOG_ROUTES: Allowed[] = [
  {
    methods: ["GET"],
    path: rx("/v1/explore/(popular|popular/albums|most-saved)"),
    query: true,
  },
];

export function matchCatalogRoute(method: string, fullPath: string): Allowed | null {
  const [path = "", query, extra] = fullPath.split("?");
  if (extra !== undefined || path.includes("..") || path.includes("//")) return null;
  const route = PUBLIC_CATALOG_ROUTES.find(
    (entry) => entry.methods.includes(method as Method) && entry.path.test(path),
  );
  if (!route) return null;
  if (query !== undefined && (!route.query || !QUERY.test(query))) return null;
  return route;
}

export const catalogTransportSchema = z
  .object({
    method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
    path: z.string().min(1).max(1500),
    body: z.string().max(262_144).nullable(),
    signature: z.string().min(1).max(1024),
    timestamp: z.string().regex(/^\d{10,12}$/),
    nonce: z.string().regex(/^[a-f0-9]{16}$/),
    platform: z.enum(["windows", "macos", "linux", "desktop"]),
  })
  .strict()
  .superRefine((data, ctx) => {
    const route = matchCatalogRoute(data.method, data.path);
    if (!route) {
      ctx.addIssue({ code: "custom", message: "Catalog operation not allowed", path: ["path"] });
      return;
    }
    if (data.method === "GET" && data.body !== null) {
      ctx.addIssue({ code: "custom", message: "Unexpected request body", path: ["body"] });
    }
  });

export type CatalogTransportInput = z.infer<typeof catalogTransportSchema>;
