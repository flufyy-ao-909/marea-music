import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

export default defineConfig(({ command }) => ({
  plugins: [
    tanstackStart({
      server: { entry: "server" },
      importProtection: {
        behavior: "error",
        client: {
          files: ["**/server/**"],
          specifiers: ["server-only"],
        },
      },
    }),
    viteReact(),
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    ...(command === "build"
      ? [
          nitro({
            preset: process.env["DESKTOP_BUILD"] === "1" ? "node-server" : "cloudflare-module",
            ...(process.env["DESKTOP_BUILD"] === "1"
              ? {}
              : { cloudflare: { nodeCompat: true, deployConfig: true } }),
            output: {
              dir: ".output",
              serverDir: ".output/server",
              publicDir: ".output/public",
            },
          }),
        ]
      : []),
  ],
}));
