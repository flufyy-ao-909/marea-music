<p align="center">
  <img src="docs/assets/banner.png" alt="Marea — tu música, en calma" width="100%" />
</p>

<p align="center">
  <a href="https://marea.flufyy.workers.dev"><img alt="Abrir Marea" src="https://img.shields.io/badge/APP-abrir_Marea-e4f77e?style=for-the-badge&labelColor=0b0d09" /></a>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
  <img alt="TanStack Start" src="https://img.shields.io/badge/TanStack_Start-FF4154?style=for-the-badge" />
  <img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare_Workers-F38020?style=for-the-badge&logo=cloudflare&logoColor=white" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" />
</p>

<h3 align="center">Tu música, en calma.</h3>

<p align="center">
  Reproductor web y PWA con catálogo de YouTube Music, letras sincronizadas, biblioteca en la nube,<br />
  listas compartidas y una comunidad para escuchar de verdad.
</p>

<p align="center">
  <b><a href="https://marea.flufyy.workers.dev">Abrir la app</a></b> ·
  <a href="https://marea.flufyy.workers.dev/launch">Lanzamiento</a> ·
  <a href="https://marea.flufyy.workers.dev/terms">Términos</a> ·
  <a href="https://marea.flufyy.workers.dev/privacy">Privacidad</a> ·
  <a href="https://marea.flufyy.workers.dev/age">Edad</a>
</p>

> **Licencia:** uso personal y privado únicamente. Puedes copiar el código para un proyecto tuyo que no sea público, pero no puedes publicarlo, desplegarlo, compartirlo ni usarlo comercialmente. Lee [Licencia](#licencia) y [LICENSE](LICENSE).

## Contenido

- [Capturas](#capturas)
- [Qué es Marea](#qué-es-marea)
- [Arquitectura](#arquitectura)
- [Stack](#stack)
- [Empezar en local](#empezar-en-local)
- [Variables de entorno](#variables-de-entorno)
- [Base de datos](#base-de-datos)
- [Audio y resolución](#audio-y-resolución)
- [Comunidad y Discord](#comunidad-y-discord)
- [Rutas](#rutas)
- [Estructura](#estructura)
- [Legal y edad](#legal-y-edad)
- [Despliegue](#despliegue)
- [Scripts](#scripts)
- [Problemas típicos](#problemas-típicos)
- [Licencia](#licencia)

## Capturas

<p align="center">
  <img src="docs/assets/screenshots/v2/radio-desktop-es.png" width="100%" alt="Radios de Marea en escritorio: 22 emisoras con canciones que ya conoces" />
</p>
<p align="center"><sub>Escritorio · Radios con canciones conocidas y reproductor propio</sub></p>

<p align="center">
  <img src="docs/assets/screenshots/v2/home-es.png" width="170" alt="Inicio de Marea en móvil: Mi Wave, mixes y canciones reales" />
  <img src="docs/assets/screenshots/v2/search-es.png" width="170" alt="Búsqueda de Bad Bunny con canciones y portadas reales" />
  <img src="docs/assets/screenshots/v2/player-es.png" width="170" alt="Reproductor con «Tití Me Preguntó», de Bad Bunny" />
  <img src="docs/assets/screenshots/v2/lyrics-es.png" width="170" alt="Letra sincronizada de «Tití Me Preguntó», de Bad Bunny" />
  <img src="docs/assets/screenshots/v2/radio-es.png" width="170" alt="Radios en móvil: Pop del momento, Reggaetón y Perreo clásico" />
</p>
<p align="center"><sub>Móvil · Inicio, búsqueda, reproductor, letras y radios</sub></p>

<p align="center">
  <img src="docs/assets/screenshots/v2/lyrics-desktop-es.png" width="92%" alt="Letra sincronizada en el reproductor de Marea en escritorio" />
</p>
<p align="center"><sub>Reproductor en escritorio con letra sincronizada</sub></p>

## Qué es Marea

Marea reúne en una sola app web lo que normalmente está repartido entre un reproductor, una biblioteca y una red social: buscas en el catálogo de YouTube Music, escuchas en streaming, sigues la letra línea a línea, guardas tu música en la nube y compartes listas, publicaciones, historias y mensajes con tu comunidad. Se usa desde el navegador y se instala como PWA en el móvil.

| Área | Detalle |
| --- | --- |
| Música | Catálogo público de YouTube Music, búsqueda, álbumes, artistas, mixes diarios, cola, aleatorio, repetir y ecualizador de 10 bandas |
| Audio | Reproductor propio: stream directo en el móvil (el modo que sigue sonando con la pantalla bloqueada), ecualizador de 10 bandas opt-in en el móvil y fijo en el ordenador, proxy en `/api/audio` y resolutor opcional en `resolver/` |
| Letras | LRCLIB con lyrics.ovh como respaldo; letras sincronizadas palabra a palabra y varios estilos visuales |
| Cuenta | Supabase Auth: correo/contraseña y Discord, con aceptación obligatoria de Términos y Privacidad |
| Biblioteca | Me gusta, listas, álbumes, artistas y listas guardadas **en la cuenta** (Supabase), sincronizadas entre dispositivos con Realtime. El historial de escucha sigue siendo local |
| Listas compartidas | Listas colaborativas con miembros `viewer`/`editor`, invitación por `@usuario` o correo, visibilidad pública o privada y RPCs `security definer` |
| Perfiles | Nombre, `@usuario`, estado, bio, color de acento, avatar y portada (Supabase Storage) con página pública en `/u/<usuario>` |
| Comunidad | Feed con publicaciones, listas adjuntas y me gusta; historias de 24 h; mensajes directos; directorio en `/people`; invitaciones y misiones |
| Subidas | Subidas comunitarias de audio con portada (`music_uploads` y bucket `uploads`) |
| Moderación | Rol `admin` en `profiles` con acceso a todas las listas y borrado de contenido, protegido por un trigger |
| App | PWA instalable con instrucciones por navegador, diez idiomas, diseño móvil/escritorio y ajustes completos |

Lo que se guarda en la cuenta viaja entre dispositivos: al abrir la app se refresca la sesión y Realtime avisa de los cambios hechos en otro dispositivo. La reproducción, la cola y el historial no se sincronizan.

## Arquitectura

```mermaid
flowchart LR
  subgraph cliente["Móvil o escritorio"]
    PWA["PWA / navegador<br/>React 19 + TanStack Start"]
  end

  subgraph cf["Cloudflare"]
    W["Worker Marea<br/>SSR + API"]
    KV[("KV · AUDIO_KV<br/>audio AAC")]
    BR["Browser Run<br/>Chromium"]
    BK["Broker<br/>marea-resolver"]
  end

  SB[("Supabase<br/>Auth · Postgres + RLS<br/>Storage · Realtime")]
  YT["YouTube Music<br/>innertube"]
  HOME["resolver/poller<br/>equipo en casa"]

  PWA -->|HTTPS| W
  PWA <-->|sesión, biblioteca, social| SB
  W -->|RLS y Realtime| SB
  W -->|lee audio| KV
  W -->|resuelve y descarga| BR
  BR -->|AAC a /api/ingest| KV
  W <-->|cola de peticiones| BK
  BK <-->|poller| HOME
  HOME -->|yt-dlp + PO token| YT
  W -->|búsqueda y metadatos| YT
  BR -->|cliente móvil| YT
```

- **Interfaz:** React 19 con TanStack Start (SSR en el Worker) y TanStack Router por archivos. Las páginas públicas (`/launch`, `/terms`, `/privacy`, `/age`) se renderizan sin sesión; el resto pasa por el acceso.
- **Datos:** Supabase guarda cuentas, perfiles, listas, biblioteca, actividad social y archivos; todo el acceso a tablas pasa por Row Level Security.
- **Audio:** el Worker sirve el audio desde su caché (`AUDIO_KV`; el código ya prefiere R2 si existe el binding `AUDIO_BUCKET`). Si una canción no está guardada, la resuelve el equipo de casa a través del broker o, como alternativa, el Worker con Browser Run.
- **Legal:** los textos viven en `docs/legal/` y se importan en tiempo de build como Markdown (`?raw`) en las rutas `/terms`, `/privacy` y `/age`.

## Stack

| Capa | Tecnología |
| --- | --- |
| Interfaz | React 19, TanStack Router, TanStack Query, Tailwind CSS 4, Radix UI, lucide-react |
| Lenguaje | TypeScript 5.8 |
| Servidor | TanStack Start + Nitro (preset `cloudflare-module`) en Cloudflare Workers |
| Datos | Supabase: Auth, Postgres con RLS, Storage y Realtime |
| Audio | YouTube Music (innertube), Cloudflare KV `AUDIO_KV`, Browser Run, broker `marea-resolver` y `resolver/` en casa |
| Letras | LRCLIB, LRCMux, lyrics.ovh y traducción con Google |
| Comunidad | Bot de Discord con `discord.js` (`bot/`) y OAuth para vincular cuentas |
| Calidad | Vitest, ESLint y Prettier |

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
| `MAREA_BROKER_URL`, `MAREA_BROKER_TOKEN` | secreto del Worker; opcional | Broker (`resolver/broker/`) que conecta el poller de casa sin túnel |
| `MAREA_INGEST_TOKEN` | secreto del Worker; opcional | Token compartido con el poller para subir audio a `/api/ingest` |
| `MAREA_RESOLVER_URL`, `MAREA_RESOLVER_TOKEN` | secreto del Worker; opcional | Resolutor propio por túnel HTTP (modo alternativo) |

```bash
npx wrangler secret put DISCORD_CLIENT_ID
npx wrangler secret put DISCORD_CLIENT_SECRET
npx wrangler secret put DISCORD_BOT_TOKEN
npx wrangler secret put DISCORD_GUILD_ID
npx wrangler secret put DISCORD_MEMBER_ROLE_ID   # opcional
```

Los secretos solo existen en Cloudflare; `.env` es para desarrollo local y no se versiona. Los bindings del Worker (`ASSETS`, `AUDIO_KV`, `BROWSER`, `RESOLVER_BROKER`) están declarados en `wrangler.jsonc`. La configuración del audio y del resolutor está detallada en [`resolver/README.md`](resolver/README.md).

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
5. Las migraciones crean los buckets públicos `profile` y `uploads` con políticas por carpeta de usuario y publican las tablas en `supabase_realtime`.

Tablas principales:

| Tabla | Contenido |
| --- | --- |
| `profiles` | Perfil público, `@usuario`, rol (`user` / `admin`), aceptación legal (`terms_*`, `privacy_*`) y verificación de edad (`birth_date`, `country_code`, `age_verified_at`) |
| `playlists`, `playlist_tracks`, `playlist_members` | Listas personales (`kind = personal`) y compartidas (`kind = shared`) |
| `library_likes`, `library_saved`, `library_dislikes` | Me gusta, elementos guardados y canciones vetadas de los mixes |
| `user_taste` | Gustos musicales calculados para mixes y recomendaciones |
| `follows` | Relaciones de seguimiento entre perfiles |
| `feed_posts`, `feed_likes` | Publicaciones del feed y sus me gusta |
| `stories`, `messages` | Historias de 24 h y mensajes directos |
| `invites` | Códigos de invitación, canjes y recompensas de la campaña |
| `music_uploads` | Subidas comunitarias de audio |

Las vistas `playlist_overview`, `playlist_member_overview`, `feed_overview` y `story_overview` ya resuelven autor, contadores y permisos del observador. Todo el acceso pasa por RLS: cada usuario lee y escribe lo suyo, y `can_read_playlist`, `can_edit_playlist`, `share_playlist` y `remove_playlist_member` centralizan los permisos de las listas compartidas. Las tablas sociales exigen `public.has_social_access()` (edad verificada y documentos aceptados); las listas personales y la biblioteca no dependen de esa condición.

## Audio y resolución

Marea no depende de que el móvil cargue el audio desde una URL externa que caduca: el audio se guarda en el servidor y se sirve desde la propia web con soporte de rangos.

1. `/api/audio?id=<videoId>` busca la canción en la caché (`AUDIO_KV`, o R2 si existe `AUDIO_BUCKET`) y la devuelve en AAC con `Content-Range` para que el reproductor pueda buscar y seguir con la pantalla bloqueada.
2. Si no está guardada y el broker está configurado, el Worker encola la petición en `RESOLVER_BROKER`; el poller del equipo de casa la resuelve con `yt-dlp` y un PO token, y sube el AAC a `/api/ingest`.
3. Si no hay equipo en casa disponible, el Worker intenta resolver el audio por su cuenta; cuando YouTube responde con un control de bots, pide el audio con un cliente móvil desde Cloudflare Browser Run y lo guarda con el mismo `ingest`.
4. A partir de ahí la canción queda cacheada: suena al instante aunque YouTube vuelva a bloquear la petición o el equipo de casa esté apagado.

El flujo completo del resolutor (broker, poller, túneles alternativos y secretos) está en [`resolver/README.md`](resolver/README.md).

## Comunidad y Discord

El servidor **Marea Music** es el punto de encuentro del proyecto: verificación por reacción, roles, sugerencias, reportes de bugs, pruebas beta y un canal de auditoría gestionado por el bot de `bot/`.

- Invitación permanente: <https://discord.gg/7XbMwPkvQ8>
- Integración en la app: OAuth (`identify`, `email`, `guilds`, `guilds.join`) y callback `/api/discord/join` con `guilds.join`. Sin los secretos del Worker, el botón de Discord queda desactivado y el resto de la app funciona igual.
- Guía completa (IDs, canales, honeypot, bot y permisos): [`docs/DISCORD.md`](docs/DISCORD.md) y [`bot/README.md`](bot/README.md).

## Rutas

| Ruta | Página |
| --- | --- |
| `/` | Inicio, mixes y recomendaciones |
| `/search` | Búsqueda de canciones, álbumes y artistas |
| `/album/$id`, `/artist/$id`, `/mix/$id` | Detalle del catálogo |
| `/playlist/$id`, `/collection/$id`, `/shared/$id` | Listas propias, colecciones y listas compartidas |
| `/library`, `/library/liked` | Biblioteca y me gusta |
| `/feed`, `/messages`, `/people` | Comunidad |
| `/radio`, `/uploads`, `/invite`, `/missions` | Radio, subidas comunitarias, invitaciones y misiones |
| `/u/$username` | Perfil público |
| `/settings` | Ajustes, cuenta, perfil, instalación y biblioteca en la nube |
| `/launch` | Landing de lanzamiento (pública) |
| `/terms`, `/privacy`, `/age` | Términos, privacidad y edad (públicas, en español e inglés) |
| `/api/audio` | Audio con caché y soporte de rangos |
| `/api/ingest` | Subida interna de audio resuelto o descargado |
| `/api/discord/join`, `/api/discord/verify` | Callback de incorporación y verificación con Discord |
| `/api/launch` | Datos de la campaña de lanzamiento |

## Estructura

```
docs/
  legal/             textos legales ES/EN que renderizan /terms, /privacy y /age
  assets/            banner y capturas del README
  DISCORD.md         guía del servidor de Discord
src/
  routes/            páginas y endpoints (TanStack Router, basado en archivos)
  components/        UI de la app, reproductor, ajustes, feed, legal y biblioteca
  lib/
    auth/            cliente de Supabase, sesión y utilidades de usuario
    catalog/         cliente de YouTube Music, resolución y caché de audio
    library/         biblioteca: store local, capa cloud y hooks
    lyrics/          proveedores y traducción de letras
    player/          motor de audio, cola, ecualizador y letras
    social/          listas compartidas, perfiles, feed, historias, mensajes e invitaciones
    uploads/         subidas comunitarias
    sync.ts          hook de sincronía con Realtime
  styles.css
supabase/migrations/ esquema, RLS, RPCs y Realtime
resolver/            resolutor domiciliario y broker para el audio
bot/                 bot de Discord
promo/               página animada y clips para publicitar la app
public/              manifest, iconos, assets estáticos y changelog
scripts/             anuncio del changelog en Discord
```

## Legal y edad

Marea se puede usar para escuchar música a cualquier edad. Solo las funciones sociales (perfil público, seguidores, feed, historias, mensajes, `/people`, listas compartidas, invitaciones y subidas comunitarias) tienen una edad mínima, que depende del país: entre 13 y 16 años en la UE/EEE según el Estado miembro (14 en España, 15 en Francia, 16 en Alemania, Irlanda, Países Bajos y Polonia), 13 en Estados Unidos y Reino Unido, 14 en Corea del Sur y China, y 16 para redes sociales en Australia. Si la ley local exige más edad o consentimiento parental, prevalece la ley local.

Al crear la cuenta hay que aceptar los Términos y la Política de privacidad; la fecha y la versión aceptadas se guardan en el perfil (las cuentas de Discord o anteriores pasan por una pantalla de aceptación obligatoria). Las funciones sociales están bloqueadas en la interfaz y en la base de datos (RLS) hasta verificar la edad indicando país y fecha de nacimiento en Ajustes o en cualquier página social. Si no se cumple la edad mínima, la música, la búsqueda y la biblioteca personal siguen disponibles.

| Documento | Página | Fuente |
| --- | --- | --- |
| Términos y condiciones | <https://marea.flufyy.workers.dev/terms> | [`docs/legal/terms.es.md`](docs/legal/terms.es.md) · [`terms.en.md`](docs/legal/terms.en.md) |
| Política de privacidad | <https://marea.flufyy.workers.dev/privacy> | [`docs/legal/privacy.es.md`](docs/legal/privacy.es.md) · [`privacy.en.md`](docs/legal/privacy.en.md) |
| Política de edad | <https://marea.flufyy.workers.dev/age> | [`docs/legal/age.es.md`](docs/legal/age.es.md) · [`age.en.md`](docs/legal/age.en.md) |

Las tres páginas son públicas, tienen selector de idioma español/inglés y están enlazadas desde el acceso, el pie de Ajustes y la landing de lanzamiento. Para asuntos legales o solicitudes de privacidad (incluido el borrado de cuenta), el cauce es el [Discord oficial](https://discord.gg/7XbMwPkvQ8).

<p align="center">
  <img src="docs/assets/screenshots/login.png" width="720" alt="Acceso de Marea con enlaces a Términos, Privacidad y Edad" />
</p>
<p align="center"><sub>Acceso a Marea: los enlaces legales aparecen bajo el formulario y en Ajustes.</sub></p>

## Despliegue

```bash
npm run deploy
```

`npm run deploy` ejecuta el build, publica con Wrangler usando la configuración que genera Nitro (`.output/server/wrangler.json`) y lanza `scripts/announce.mjs`, que anuncia en Discord la última entrada de `public/changelog.json`. Para desplegar sin anunciar:

```bash
npm run build
npx wrangler deploy --config .output/server/wrangler.json
```

El build genera el Worker y los assets en `.output/`; `wrangler.jsonc` define los bindings (`ASSETS`, `AUDIO_KV`, `BROWSER`, `RESOLVER_BROKER`), `nodejs_compat` y la observabilidad. El edge puede tardar unos segundos en servir la versión nueva.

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
| `npm run test:watch` | Tests en modo vigilancia |
| `npm run deploy` | Build + deploy a Cloudflare + anuncio del changelog |

## Problemas típicos

- **El botón de instalar no hace nada**: usa Chrome/Edge en Android o Safari en iOS; el diálogo nativo solo aparece cuando el navegador lo ofrece y la app no está instalada.
- **Un cambio no llega a otro dispositivo**: en DevTools → Network → WS debe existir `wss://<ref>.supabase.co/realtime/v1/websocket`, y las tablas deben estar en la publicación `supabase_realtime`.
- **El bot no añade al servidor**: el bot necesita estar en el servidor con `CREATE_INSTANT_INVITE` (y `MANAGE_GUILD` para roles), y el redirect `/api/discord/join` debe estar registrado en el portal.
- **Error de CORS o sesión tras cambiar de dominio**: faltan las Redirect URLs nuevas en Supabase.
- **No hay biblioteca en la nube**: revisa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; sin ellas la app usa solo almacenamiento local.
- **Una canción nueva tarda o no suena**: la primera reproducción necesita el Worker, Browser Run o el poller de casa; si el broker no está configurado, revisa los secretos `MAREA_*` y `AUDIO_KV`. Las canciones ya guardadas suenan aunque el equipo de casa esté apagado.

## Licencia

**Marea Personal Use License 1.0** — ver [LICENSE](LICENSE). Resumen, no sustituye al texto legal:

| Puedes | No puedes |
| --- | --- |
| Leer, descargar y copiar el código | Publicar, desplegar o alojar la app (o una versión modificada) en internet |
| Ejecutarlo en tus dispositivos o en una red privada | Compartirlo, redistribuirlo, venderlo o sublicenciarlo |
| Modificarlo para tu uso privado | Publicar forks, parches o derivados, o meterlo en un proyecto público |
| Guardar tu versión modificada en un repositorio privado | Usarlo con fines comerciales |

La licencia termina sola si la incumples: en ese caso debes dejar de usarlo y borrar las copias. Las dependencias de `package.json` mantienen sus propias licencias.
