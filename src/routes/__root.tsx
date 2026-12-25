import "@/lib/pwa-install";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { AppShell } from "@/components/app/AppShell";
import { signOut } from "@/lib/auth/actions";
import { useT } from "@/lib/i18n";

function NotFoundComponent() {
  const t = useT();
  useEffect(() => {
    document.title = `${t("status.notFound")} — Marea`;
  }, [t]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{t("status.notFound")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("status.notFoundText")}</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("status.backHome")}
          </Link>
        </div>
        <p className="mt-4 text-[11.5px] text-muted-foreground/50">
          O puedes quedarte en el{" "}
          <Link
            to="/naufragio"
            className="underline decoration-dotted underline-offset-4 transition-colors hover:text-muted-foreground"
          >
            naufragio
          </Link>
          .
        </p>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const t = useT();
  const router = useRouter();

  const errorMessage = error instanceof Error ? error.message : String(error);
  const errorStack = error instanceof Error ? error.stack : undefined;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("status.error")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("status.errorText")}</p>
        {errorMessage && (
          <div className="mt-4 max-h-40 overflow-auto rounded-lg bg-destructive/10 p-3 text-left font-mono text-xs text-destructive">
            <p className="font-semibold">{errorMessage}</p>
            {errorStack && (
              <pre className="mt-1 text-[11px] opacity-80 whitespace-pre-wrap">{errorStack}</pre>
            )}
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("common.retry")}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-foreground/10"
          >
            {t("nav.home")}
          </a>
          <button
            onClick={() => {
              void signOut()
                .catch(() => undefined)
                .finally(() => {
                  window.location.href = "/";
                });
            }}
            className="inline-flex items-center justify-center rounded-md border border-destructive/30 bg-destructive/10 px-4 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/20"
          >
            {t("status.signOut")}
          </button>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#080908" },
      { name: "color-scheme", content: "dark" },
      { name: "application-name", content: "Marea" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Marea" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "format-detection", content: "telephone=no" },
      { title: "Marea" },
      {
        name: "description",
        content:
          "Marea, tu música en el navegador: catálogo, listas compartidas, letras sincronizadas y biblioteca en la nube.",
      },
      { name: "author", content: "Marea" },
      { property: "og:site_name", content: "Marea" },
      { property: "og:title", content: "Marea" },
      {
        property: "og:description",
        content:
          "Marea, tu música en el navegador: catálogo, listas compartidas, letras sincronizadas y biblioteca en la nube.",
      },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "es_ES" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon", sizes: "16x16 32x32" },
      { rel: "icon", href: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
      { rel: "icon", href: "/icons/icon-512.png", type: "image/png", sizes: "512x512" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png", sizes: "180x180" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className="dark">
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('marea:theme');if(t==='light')document.documentElement.classList.remove('dark');else document.documentElement.classList.add('dark');}catch(e){}",
          }}
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

const PUBLIC_PATHS = new Set(["/launch", "/terms", "/privacy", "/age"]);

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // The launch campaign and the legal pages are public faces of Marea: they
  // must render without a session instead of falling behind the login gate.
  const isPublic = useRouterState({
    select: (state) => PUBLIC_PATHS.has(state.location.pathname.replace(/\/+$/, "") || "/"),
  });

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      {isPublic ? (
        <Outlet />
      ) : (
        <AppShell>
          <Outlet />
        </AppShell>
      )}
    </QueryClientProvider>
  );
}
