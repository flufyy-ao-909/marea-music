import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { linerTransportSchema } from "./transport-schema";

// Desktop-compatible bridge to the official Liner API. Liner, not Cloud Auth, validates
// the user's credentials and bearer token. No shared Liner session, cookies, or
// credentials are stored, and only allowlisted operations reach the fixed official host.
export const linerTransport = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => linerTransportSchema.parse(input))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    try {
      const response = await fetch(`https://api.tryliner.fun${data.path}`, {
        method: data.method,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) liner/1.0.4 Chrome/134.0.6998.205 Electron/35.1.5 Safari/537.36",
          "x-client-version": "1.0.4-desktop",
          "x-platform": data.platform,
          "x-request-id": crypto.randomUUID(),
          "x-liner-signature": data.signature,
          "x-liner-timestamp": data.timestamp,
          "x-liner-nonce": data.nonce,
          ...(data.body !== null ? { "Content-Type": "application/json" } : {}),
          ...(data.token ? { Authorization: `Bearer ${data.token}` } : {}),
        },
        ...(data.body !== null ? { body: data.body } : {}),
        redirect: "manual",
        signal: AbortSignal.timeout(20_000),
      });
      const isJson = response.headers.get("content-type")?.includes("application/json") === true;
      const empty = response.status === 204 || response.status === 304;
      return {
        status: response.status,
        date: response.headers.get("date"),
        blocked: !empty && (!isJson || (response.status === 403 && !response.headers.get("x-instance"))),
        // Never relay HTML challenges, redirects, cookies, or server headers.
        body: isJson ? await response.text() : "",
      };
    } catch {
      return { status: 0, date: null, blocked: false, body: "" };
    }
  });
