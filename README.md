# Marea

Marea es un reproductor de música para el navegador con cuentas propias, catálogo de YouTube Music, biblioteca local y letras sincronizadas.

## Stack

- **Aplicación:** TanStack Start + Vite.
- **Hosting:** Cloudflare Workers mediante Nitro (`cloudflare-module`).
- **Cuentas:** Supabase Auth (email, Google y Discord).
- **Catálogo:** YouTube Music público.
- **Letras:** LRCLIB y lyrics.ovh como respaldo.
- **Comunidad:** bot de Discord que verifica la cuenta y la añade al servidor.

## Desarrollo local

```bash
npm install
cp .env.example .env
npm run dev
```

Las variables `VITE_*` se leen en el navegador. No pongas secretos en ellas.

## Cloudflare

El build genera un Worker en `.output/server` y los assets en `.output/public`.

```bash
npm run build
npm run deploy
```

El nombre del Worker está en `wrangler.jsonc` y en la configuración generada por Nitro (`marea`).

Variables públicas de build (Cloudflare Pages/Workers build o `.env` local):

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_DISCORD_INVITE_URL=
```

Secretos del Worker (nunca en el repositorio):

```bash
npx wrangler secret put DISCORD_BOT_TOKEN
npx wrangler secret put DISCORD_GUILD_ID
npx wrangler secret put DISCORD_MEMBER_ROLE_ID   # opcional
```

## Bot de Discord

1. Crea una aplicación en el Discord Developer Portal. La misma aplicación debe ser el cliente OAuth y el bot.
2. En **OAuth2 → Redirects**, añade `https://<project-ref>.supabase.co/auth/v1/callback` y las URLs de la app.
3. Declara los scopes `identify`, `email`, `guilds` y `guilds.join` en la aplicación.
4. Añade el bot al servidor con permiso **Crear invitación instantánea** (`CREATE_INSTANT_INVITE`). El endpoint de Discord exige que el bot esté en el servidor y tenga ese permiso.
5. Copia el ID del servidor (modo desarrollador) en `DISCORD_GUILD_ID`.
6. Configura el proveedor Discord en Supabase con el Client ID y Client Secret de esa misma aplicación.
7. Define `DISCORD_BOT_TOKEN` como secreto del Worker.

El token de Discord del usuario solo se usa inmediatamente después de iniciar sesión con Discord; Supabase no lo conserva. Por eso la incorporación automática ocurre en ese momento. Si entras con correo o Google, vincula Discord y vuelve a iniciar sesión con Discord para que el bot pueda verificarte. Si el servidor tiene verificación por miembros, Discord puede dejar al usuario en estado pendiente hasta que complete esa verificación.

## Notas

- La biblioteca (likes, listas, guardados e historial) se guarda por cuenta en `localStorage`; todavía no se sincroniza entre dispositivos.
- La biblioteca anterior no se ha migrado.
- Las letras sin sincronizar se muestran como texto plano; las sincronizadas se animan palabra a palabra.
