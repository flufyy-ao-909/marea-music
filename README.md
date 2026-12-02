# Marea

Reproductor de música para el navegador con catálogo de YouTube Music, cuentas propias, biblioteca en la nube, listas compartidas, perfiles con feed e historias, mensajes y letras sincronizadas. Se usa como web y se instala como app en el móvil.

**App:** <https://marea.flufyy.workers.dev> · **Stack:** TanStack Start + Vite · Cloudflare Workers · Supabase · TypeScript

> **Licencia:** uso personal y privado únicamente. Puedes copiar el código para un proyecto tuyo que no sea público, pero no puedes publicarlo, desplegarlo, compartirlo ni usarlo comercialmente. Lee [Licencia](#licencia) y [LICENSE](LICENSE).

## Contenido

- [Qué incluye](#qué-incluye)
- [Empezar en local](#empezar-en-local)
- [Variables de entorno](#variables-de-entorno)
- [Base de datos](#base-de-datos)
- [Discord](#discord)
- [Rutas](#rutas)
- [Estructura](#estructura)
- [Despliegue](#despliegue)
- [Scripts](#scripts)
- [Problemas típicos](#problemas-típicos)
- [Licencia](#licencia)

## Qué incluye

| Área | Detalle |
| --- | --- |
| Música | Catálogo público de YouTube Music, búsqueda, álbumes, artistas, mixes diarios, cola, aleatorio, repetir y ecualizador de 10 bandas |
| Audio | Reproductor propio: stream directo en el móvil (el modo que sigue sonando con la pantalla bloqueada), ecualizador de 10 bandas opt-in en el móvil y fijo en el ordenador, proxy en `/api/audio` y resolutor opcional en `resolver/` |
| Letras | LRCLIB con lyrics.ovh como respaldo; letras sincronizadas palabra a palabra y varios estilos visuales |
| Cuenta | Supabase Auth: correo/contraseña y Discord. Google está preparado, pero necesita credenciales propias |
| Biblioteca | Me gusta, listas, álbumes, artistas y listas guardadas **en la cuenta** (Supabase), sincronizadas entre dispositivos con Realtime. El historial de escucha sigue siendo local |
| Listas compartidas | Listas colaborativas con miembros `viewer`/`editor`, invitación por `@usuario` o correo, visibilidad pública o privada y RPCs `security definer` |
| Perfiles | Nombre, `@usuario`, estado, bio, color de acento, avatar y portada (Supabase Storage) con página pública en `/u/<usuario>` |
| Comunidad | Feed con publicaciones, listas adjuntas y me gusta; historias de 24 h; mensajes directos; directorio en `/people` |
| Moderación | Rol `admin` en `profiles` con acceso a todas las listas y borrado de contenido, protegido por un trigger |
| App | PWA instalable con instrucciones por navegador, diseño móvil/escritorio y ajustes completos |

Lo que se guarda en la cuenta viaja entre dispositivos: al abrir la app se refresca la sesión y Realtime avisa de los cambios hechos en otro dispositivo. La reproducción, la cola y el historial no se sincronizan.

## Empezar en local

```bash
npm install
cp .env.example .env    # rellena las variables públicas
npm run dev
```

La app queda en <http://127.0.0.1:3000> (o el puerto que indique Vite).

Requisitos:

- Node 20 o superior.
- Un proyecto de Supabase con el esquema aplicado (siguiente apartado).
- Opcional: Wrangler autenticado (`npx wrangler login`) para desplegar y para guardar los secretos de Discord.

Sin las variables de Supabase la app arranca, pero no hay sesión ni biblioteca en la nube.

## Variables de entorno

Las variables `VITE_*` se compilan en el cliente: **nunca** pongas secretos ahí.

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

Los secretos solo existen en Cloudflare; `.env` es para desarrollo local y no se versiona.

## Base de datos

1. Crea el proyecto en Supabase y copia `Project URL` y la `publishable key` en `.env`.
2. Aplica el esquema (las migraciones están en `supabase/migrations`):

   ```bash
   npx supabase db push \
     --db-url "postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres" \
     --include-all --yes
   ```

   Con `--db-url` no hace falta `supabase link` ni access token.
3. En **Authentication → URL Configuration** pon la Site URL y añade `https://<tu-dominio>/**` a las Redirect URLs. Sin esto el login vuelve a la URL equivocada.
4. En **Authentication → Providers** activa Email y Discord. Activa *Allow manual linking* si quieres vincular proveedores a una misma cuenta.
5. Las migraciones crean el bucket público `profile` con políticas por carpeta de usuario y publican las tablas en `supabase_realtime`.

Tablas principales:

| Tabla | Contenido |
| --- | --- |
| `profiles` | Perfil público, `@usuario` y rol (`user` / `admin`) |
| `playlists`, `playlist_tracks`, `playlist_members` | Listas personales (`kind = personal`) y compartidas (`kind = shared`) |
| `library_likes`, `library_saved`, `library_dislikes` | Me gusta, elementos guardados y canciones vetadas de los mixes |
| `feed_posts`, `feed_likes` | Publicaciones del feed y sus me gusta |
| `stories`, `messages` | Historias de 24 h y mensajes directos |

Las vistas `playlist_overview`, `playlist_member_overview`, `feed_overview` y `story_overview` ya resuelven autor, contadores y permisos del observador. Todo el acceso pasa por RLS: cada usuario lee y escribe lo suyo, y `can_read_playlist`, `can_edit_playlist`, `share_playlist` y `remove_playlist_member` centralizan los permisos de las listas compartidas.

## Discord

La misma aplicación del Discord Developer Portal es cliente OAuth y bot.

1. **OAuth2 → Redirects**: añade `https://<ref>.supabase.co/auth/v1/callback` y `https://<tu-dominio>/api/discord/join`.
2. Scopes: `identify`, `email`, `guilds`, `guilds.join`.
3. Invita el bot con `CREATE_INSTANT_INVITE` y `MANAGE_GUILD` si quieres gestionar roles.
4. Copia el Client ID/Secret (OAuth2) y el token del bot (Bot) como secretos del Worker.

**Servidor actual:** `Marea Music` (`1575554789453070530`) · invitación permanente <https://discord.gg/7XbMwPkvQ8>

| Elemento | Valor |
| --- | --- |
| `DISCORD_GUILD_ID` | `1575554789453070530` |
| `DISCORD_MEMBER_ROLE_ID` (`Miembro`, se da al entrar) | `1576165671023415347` |
| Rol `Colaborador` | `1576165672189300948` |
| Rol `Moderador` (moderar mensajes y miembros) | `1576165672181039254` |
| Rol `Verified` (abre el servidor tras verificarse) | `1576187325220917320` |
| Roles de self-roles (`Beta Tester`, `Announcements`, `Recommendations`) | `1576178014432264195`, `1576178013324841154`, `1576178013681360906` |

### Canales

Los nombres están en inglés para que el bot y los logs tengan una ruta estable:

| Categoría | Canales |
| --- | --- |
| **📌 INFORMATION** (`1576165672143163453`) | `✅・verify` `1576187398704857170`, `📢・announcements` `1576165729504460923`, `📜・rules` `1576165704191836331`, `🔗・links` `1576165703898370158`, `🎭・self-roles` `1576177660172967986`, `🍯・spam-trap` `1576187398348476426` |
| **💬 COMMUNITY** (`1575554790937596036`) | `💭・general` `1575554790937596037`, `👋・introductions` `1576165703323492403`, `🎵・music` `1576165703344459880`, `🎧・recommendations` `1576165703298580610`, `🎬・clips-and-highlights` `1575554790937596038` |
| **🌊 MAREA (PROJECT)** (`1576165672499675156`) | `💡・suggestions` `1576165731203026944`, `🐛・bug-reports` `1576165730049597491`, `🧪・beta-testing` `1576165729785348156` |
| **🤖 BOTS & COMMANDS** (`1576177659724038174`) | `🤖・bot-commands` `1576177711729213455` |
| **🔊 VOICE CHANNELS** (`1575554790937596039`) | `☕・Lounge` `1575554790937596040`, `🎮・Gaming` `1575554790937596041`, `🎶・Music Stage` `1576177660495659214` |
| **🛡️ ADMINISTRATION** (`1576177659342491851`) | `🛡️・staff-chat` `1576177716837748757`, `📋・audit-logs` `1576177712509358101` (privada: solo `Moderador` y los bots) |

Queda una categoría `STAFF` antigua (`1576165670414979285`) oculta a `@everyone` que un bot sin `Administrador` no puede editar ni borrar; se puede eliminar a mano desde Discord.

### Verificación y honeypot

El servidor está cerrado hasta que cada persona se verifica:

| Pieza | Cómo funciona |
| --- | --- |
| `✅・verify` (`1576187398704857170`) | Único canal público con el mensaje de verificación (`1576187602175000620`, en inglés/español/ruso). Una reacción ✅ da el rol `Verified` y aparecen todas las categorías. |
| `📜・rules` | Visible sin verificar para que las reglas se lean antes de entrar. |
| `🍯・spam-trap` (`1576187398348476426`) | Honeypot: lo ven solo las cuentas sin `Verified` y cualquiera que escriba ahí se lleva el mensaje borrado y un timeout de 24 h con su `[MOD]` en el feed. |

En Discord, las cinco categorías visibles tienen `Ver canal` denegado para `@everyone` y concedido a `Verified`; quien entra sin el rol solo ve esos tres canales. El dueño y los administradores siguen viéndolo todo.

### Bot del servidor

`bot/` es un proceso Node con `discord.js` que mantiene el gateway y ejecuta los flujos: verificación por reacción, honeypot, bienvenida y rol al entrar, automoderación con aviso y timeout, votos e hilo en las sugerencias, self-roles por reacción y el feed `[JOIN]`/`[MOD]`/`[SUGGESTION]` en `#📋・audit-logs`. Instrucciones, permisos y variables en [`bot/README.md`](bot/README.md). El Worker no puede mantener esa conexión, así que el bot se ejecuta aparte.

Ajustes manuales que Discord no deja hacer a un bot sin `Administrador`: subir el rol `Programando` por encima de `Miembro`, `Verified` y los roles de self-roles en **Roles**, y activar los *Privileged Gateway Intents* de miembros y contenido de mensajes en el portal. Para darle administrador hay que reautorizarlo desde el enlace del `bot/README.md` (`permissions=8`): el rol de un bot es gestionado y la API lo rechaza.

Supabase no conserva el token de Discord del usuario, así que la incorporación automática al servidor ocurre en `/api/discord/join`: un callback del Worker que llama a `guilds.join` con el token del bot y vuelve a `/settings?discord=joined|already|error|unconfigured`. Sin los secretos, el botón queda desactivado y el resto de la app funciona igual.

## Rutas

| Ruta | Página |
| --- | --- |
| `/` | Inicio, mixes y recomendaciones |
| `/search` | Búsqueda de canciones, álbumes y artistas |
| `/album/$id`, `/artist/$id`, `/mix/$id` | Detalle del catálogo |
| `/playlist/$id`, `/collection/$id`, `/shared/$id` | Listas propias, colecciones y listas compartidas |
| `/library`, `/library/liked` | Biblioteca y me gusta |
| `/feed`, `/messages`, `/people` | Comunidad |
| `/u/$username` | Perfil público |
| `/settings` | Ajustes, cuenta, perfil, instalación y biblioteca en la nube |
| `/api/audio` | Proxy de audio |
| `/api/discord/join` | Callback de incorporación al servidor |

## Estructura

```
src/
  routes/            páginas y rutas de API (TanStack Router, basado en archivos)
  components/        UI de la app, reproductor, ajustes, feed y biblioteca
  lib/
    auth/            cliente de Supabase, sesión y utilidades de usuario
    catalog/         cliente de YouTube Music (innertube)
    library/         biblioteca: store local, capa cloud y hooks
    social/          listas compartidas, perfiles, feed, historias y mensajes
    player/          motor de audio, cola, ecualizador y letras
    sync.ts          hook de sincronía con Realtime
  styles.css
supabase/migrations/  esquema, RLS, RPCs y Realtime
promo/               página animada y clips para publicitar la app
public/              manifest, iconos y assets estáticos
```

## Despliegue

```bash
npm run build
npx wrangler deploy
```

El build genera el Worker y los assets en `.output/`; `wrangler.jsonc` apunta a `.output/server/index.mjs` con `nodejs_compat` y sirve los assets desde `ASSETS`. `npm run deploy` hace lo mismo usando la configuración que genera Nitro.

Para un dominio propio, añade la zona a Cloudflare, apunta los nameservers del dominio al proveedor y crea el Custom Domain en **Workers & Pages → marea → Settings → Domains & Routes**. Después actualiza la Site URL y las Redirect URLs de Supabase y el redirect `/api/discord/join` en Discord.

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

## Problemas típicos

- **El botón de instalar no hace nada**: usa Chrome/Edge en Android o Safari en iOS; el diálogo nativo solo aparece cuando el navegador lo ofrece y la app no está instalada.
- **Un cambio no llega a otro dispositivo**: en DevTools → Network → WS debe existir `wss://<ref>.supabase.co/realtime/v1/websocket`, y las tablas deben estar en la publicación `supabase_realtime`.
- **El bot no añade al servidor**: el bot necesita estar en el servidor con `CREATE_INSTANT_INVITE` (y `MANAGE_GUILD` para roles), y el redirect `/api/discord/join` debe estar registrado en el portal.
- **Error de CORS o sesión tras cambiar de dominio**: faltan las Redirect URLs nuevas en Supabase.
- **No hay biblioteca en la nube**: revisa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; sin ellas la app usa solo almacenamiento local.

## Licencia

**Marea Personal Use License 1.0** — ver [LICENSE](LICENSE). Resumen, no sustituye al texto legal:

| Puedes | No puedes |
| --- | --- |
| Leer, descargar y copiar el código | Publicar, desplegar o alojar la app (o una versión modificada) en internet |
| Ejecutarlo en tus dispositivos o en una red privada | Compartirlo, redistribuirlo, venderlo o sublicenciarlo |
| Modificarlo para tu uso privado | Publicar forks, parches o derivados, o meterlo en un proyecto público |
| Guardar tu versión modificada en un repositorio privado | Usarlo con fines comerciales |

La licencia termina sola si la incumples: en ese caso debes dejar de usarlo y borrar las copias. Las dependencias de `package.json` mantienen sus propias licencias.
