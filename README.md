# Marea

Reproductor de música para el navegador: catálogo de YouTube Music, cuentas propias, biblioteca en la nube, listas compartidas, perfiles con feed e historias, mensajes y letras sincronizadas. Funciona como web y se instala como app en el móvil.

- **App:** <https://marea.flufyy.workers.dev>
- **Stack:** TanStack Start + Vite · Cloudflare Workers (Nitro) · Supabase · TypeScript

## Qué incluye

| Área | Detalle |
| --- | --- |
| Música | Catálogo público de YouTube Music, búsqueda, álbumes, artistas, mixes diarios, cola, aleatorio, repetir y ecualizador de 10 bandas |
| Audio | Reproductor propio con proxy de audio en `/api/audio`, sesión persistente en iOS y controles en pantalla completa |
| Letras | LRCLIB con lyrics.ovh como respaldo; letras sincronizadas palabra a palabra y varios estilos visuales |
| Cuenta | Supabase Auth: correo/contraseña y Discord. Google está preparado pero necesita credenciales propias |
| Biblioteca | Me gusta, listas, álbumes, artistas y listas guardadas **en la cuenta** (Supabase), sincronizadas entre dispositivos con Realtime. El historial de escucha sigue siendo local |
| Listas compartidas | Listas colaborativas con miembros `viewer`/`editor`, invitación por `@usuario` o correo, visibilidad pública o privada y RPCs con `security definer` |
| Perfiles | Nombre, `@usuario`, estado, bio, color de acento, avatar y portada (subida a Supabase Storage) y página pública en `/u/<usuario>` |
| Comunidad | Feed con publicaciones, listas adjuntas y me gusta; historias de 24 h; mensajes directos en `/messages`; directorio en `/people` |
| Moderación | Rol `admin` en `profiles` con acceso a todas las listas y borrado de contenido; el rol está protegido por un trigger |
| App | PWA instalable (con instrucciones por navegador), diseño móvil/escritorio y pantalla de ajustes completa |

## Empezar en local

```bash
npm install
cp .env.example .env   # rellena las variables públicas
npm run dev
```

`npm run dev` sirve en <http://127.0.0.1:3000> (o el puerto que indique Vite).

Requisitos: Node 20+ y una cuenta de Supabase. Para desplegar, Wrangler autenticado con `npx wrangler login`.

## Variables de entorno

Las `VITE_*` se compilan en el cliente: **nunca** pongas secretos ahí.

| Variable | Dónde | Para qué |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `.env` / build | URL del proyecto de Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `.env` / build | Clave publicable (anon) |
| `VITE_DISCORD_INVITE_URL` | `.env` / build | Enlace de invitación al servidor; opcional |
| `DISCORD_CLIENT_ID` | secreto del Worker | OAuth propio de `/api/discord/join` |
| `DISCORD_CLIENT_SECRET` | secreto del Worker | OAuth propio de `/api/discord/join` |
| `DISCORD_BOT_TOKEN` | secreto del Worker | Añadir al servidor con `guilds.join` |
| `DISCORD_GUILD_ID` | secreto del Worker | Servidor de destino |
| `DISCORD_MEMBER_ROLE_ID` | secreto del Worker | Rol opcional al entrar |

```bash
npx wrangler secret put DISCORD_CLIENT_ID
npx wrangler secret put DISCORD_CLIENT_SECRET
npx wrangler secret put DISCORD_BOT_TOKEN
npx wrangler secret put DISCORD_GUILD_ID
npx wrangler secret put DISCORD_MEMBER_ROLE_ID   # opcional
```

## Supabase

1. Crea el proyecto y copia `Project URL` y la `publishable key` en `.env`.
2. Aplica el esquema (las migraciones están en `supabase/migrations`):

   ```bash
   npx supabase db push --db-url "postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres" --include-all --yes
   ```

   La CLI pide un access token para `supabase link`; con `--db-url` no hace falta.
3. En **Authentication → URL Configuration** pon la Site URL y añade `https://<tu-dominio>/**` a las Redirect URLs.
4. En **Authentication → Providers** activa Email y Discord; activa *Allow manual linking* si quieres vincular proveedores.
5. La migración crea el bucket público `profile` con políticas por carpeta de usuario, y publica las tablas en Realtime.

Tablas principales: `profiles`, `playlists` (`kind`: `personal` | `shared`), `playlist_tracks`, `playlist_members`, `library_likes`, `library_saved`, `feed_posts`, `feed_likes`, `stories`, `messages`. Las vistas `playlist_overview`, `playlist_member_overview`, `feed_overview` y `story_overview` ya resuelven autor, contadores y permisos del observador.

Todo el acceso pasa por RLS: cada usuario lee y escribe lo suyo, y las funciones `can_read_playlist`, `can_edit_playlist`, `share_playlist` y `remove_playlist_member` centralizan los permisos.

## Discord

1. Crea una aplicación en el Discord Developer Portal; la misma aplicación es cliente OAuth y bot.
2. **OAuth2 → Redirects**: añade `https://<ref>.supabase.co/auth/v1/callback` y `https://<tu-dominio>/api/discord/join`.
3. Scopes: `identify`, `email`, `guilds`, `guilds.join`.
4. Invita el bot al servidor con `CREATE_INSTANT_INVITE` y `MANAGE_GUILD` si quieres gestionar roles.
5. Copia el Client ID/Secret (OAuth2) y el token del bot (Bot) como secretos del Worker.

El token de Discord del usuario no se conserva en Supabase, así que la incorporación automática al servidor ocurre en `/api/discord/join`, un callback propio del Worker que llama a `guilds.join` con el token del bot. Devuelve a `/settings?discord=joined|already|error|unconfigured`.

## Despliegue

```bash
npm run build
npx wrangler deploy
```

El build genera el Worker y los assets en `.output/`. `wrangler.jsonc` apunta a `.output/server/index.mjs`, con `nodejs_compat` y los assets servidos desde `ASSETS`. El script `npm run deploy` hace lo mismo usando la configuración que genera Nitro.

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción |
| `npm run preview` | Sirve el build |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |
| `npm test` | Tests con Vitest |
| `npm run deploy` | Build + deploy a Cloudflare |

## Estructura

```
src/
  routes/          páginas y rutas de API (TanStack Router, file based)
  components/      UI de la app, player, ajustes, feed
  lib/
    auth/          Supabase, sesión y utilidades de usuario
    catalog/       cliente de YouTube Music (innertube)
    library/       biblioteca: store local, capa cloud y hooks
    social/        listas compartidas, perfiles, feed, historias, mensajes
    player/        motor de audio, cola, ecualizador, letras
  styles.css
supabase/migrations/   esquema, RLS, RPCs, Realtime
promo/                 página animada y clips para publicitar la app
public/                manifest, iconos y assets estáticos
```

## Dominio propio

El Worker acepta un Custom Domain sobre cualquier zona activa en Cloudflare: añade el sitio, apunta los nameservers al proveedor del dominio y en **Workers & Pages → marea → Settings → Domains & Routes** añade el hostname. Después actualiza la Site URL y las Redirect URLs de Supabase.

## Problemas típicos

- **El botón de instalar no hace nada**: usa Chrome/Edge en Android o Safari en iOS; el diálogo nativo solo existe cuando el navegador lo ofrece y la app no está ya instalada.
- **No llegan los cambios a otro dispositivo**: revisa en DevTools → Network → WS que existe la conexión `wss://<ref>.supabase.co/realtime/v1/websocket`, y que las tablas están en la publicación `supabase_realtime`.
- **El bot no añade al servidor**: el bot debe estar en el servidor con `CREATE_INSTANT_INVITE`/`MANAGE_GUILD`, y el redirect `/api/discord/join` debe estar registrado en el portal.
- **Error de CORS o de sesión tras cambiar de dominio**: faltan las Redirect URLs nuevas en Supabase.

## Licencia

MIT. Consulta [LICENSE](LICENSE).
