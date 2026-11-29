# marea-bot

Bot del servidor **Marea Music** (`1575554789453070530`). Es un proceso Node aparte de la app:
la app (Worker de Cloudflare) añade gente al servidor con `guilds.join`, y este bot mantiene una
conexión de gateway con Discord para reaccionar a los eventos del servidor.

## Qué hace

| Flujo          | Disparador                                           | Acción                                                                                                                                       |
| -------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Onboarding     | `guildMemberAdd`                                     | Da el rol `Miembro`, saluda en `#👋・introductions`, manda un DM con reglas y self-roles y registra `[JOIN]`                                 |
| Automoderación | `messageCreate` en canales públicos                  | Borra el mensaje, registra `[MOD]`, avisa por DM y, al llegar al límite, aplica un timeout de 1 h y avisa en `#🛡️・staff-chat`               |
| Sugerencias    | `messageCreate` en `#💡・suggestions`                | Añade 👍 y 👎, abre un hilo de debate y registra `[SUGGESTION]`                                                                              |
| Self-roles     | Reacciones en el mensaje fijado de `#🎭・self-roles` | Da o quita `Beta Tester`, `Announcements` y `Recommendations`                                                                                |
| Verificación   | Reacción ✅ en el mensaje de `#✅・verify`           | Solo verifica si la cuenta de Discord está vinculada a un perfil de Marea; si no, manda el enlace de autorización por DM y quita la reacción |
| Honeypot       | `messageCreate` en `#🍯・spam-trap`                  | Borra el mensaje, aplica timeout de 24 h y registra `[MOD]`                                                                                  |
| Auditoría      | Todos los flujos                                     | Publica embeds con las cabeceras `[JOIN]`, `[MOD]`, `[SUGGESTION]` y `[SYSTEM]` en `#📋・audit-logs`                                         |

La automoderación cubre términos de estafa configurables, invitaciones a otros servidores y
dominios bloqueados. Los IDs por defecto son los del servidor actual, así que con el token basta.

## Puesta en marcha

1. Node 18 o superior.
2. `cp .env.example .env` y rellena `DISCORD_TOKEN` (Discord Developer Portal → tu aplicación → Bot).
3. Activa los _Privileged Gateway Intents_ en el portal (Bot → _Privileged Gateway Intents_):
   **Server Members Intent** y **Message Content Intent**. Sin el segundo, la automoderación no
   puede leer los mensajes. No se pueden activar por API: Discord rechaza el login con
   `Used disallowed intents` aunque se envíen los flags. Con el intent de miembros apagado,
   `MEMBER_INTENT=false` arranca el bot sin bienvenidas ni despedidas.
4. Invita el bot con `Administrator`, que cubre todo lo que necesitan los flujos (canales, borrar
   mensajes, timeouts, hilos, roles y ver la auditoría):

   <https://discord.com/api/oauth2/authorize?client_id=1570087561555218442&permissions=8&scope=bot>

   Abrir ese enlace con el bot ya instalado **actualiza** su rol gestionado; es la única forma de
   cambiarlo, porque Discord no deja editar por API los roles de bot (`403 50013`). Si prefieres no
   darle administrador, el mínimo es View Channels, Send Messages, Manage Messages, Embed Links, Read
   Message History, Add Reactions, Manage Roles, Manage Threads y Moderate Members
   (`permissions=1220039277536`).

   Después, arrastra el rol del bot por encima de `Miembro`, `Verified` y los roles de self-roles:
   administrador da los permisos, pero asignar un rol sigue exigiendo estar por encima en la
   jerarquía.

   Si todavía no puedes activar _Message Content Intent_, el bot arranca con
   `MESSAGE_CONTENT_INTENT=false`: verificación, honeypot, bienvenidas, self-roles y sugerencias
   funcionan, pero la automoderación de términos y enlaces no ve el texto de los mensajes.

5. `npm install && npm start`.

El rol del bot debe quedar **por encima** de `Miembro`, `Beta Tester`, `Announcements` y
`Recommendations` en **Configuración del servidor → Roles**; si no, puede leer y borrar mensajes
pero no asignar roles.

### Estado del bot `mareas_bot`

El bot que usa la app (`Programando`, id `1570087561555218442`) está en el servidor solo con
`CREATE_INSTANT_INVITE`, y su rol es gestionado: la API no permite modificarlo (`403 50013`), así que
solo se cambia reautorizando con el enlace del paso 4. Hasta entonces el proceso conecta y lee, pero
no puede borrar, reaccionar, abrir hilos, asignar roles ni aplicar timeouts, y con el servidor
cerrado tras `#✅・verify` tampoco puede dar `Verified`.

## Variables

| Variable                                           | Por defecto                                   | Uso                                                                                   |
| -------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------- |
| `DISCORD_TOKEN`                                    | —                                             | Token del bot (obligatorio)                                                           |
| `DISCORD_GUILD_ID`                                 | `1575554789453070530`                         | Servidor donde actúa                                                                  |
| `INTRODUCTIONS_CHANNEL_ID`                         | `1576165703323492403`                         | Bienvenidas                                                                           |
| `SELF_ROLES_CHANNEL_ID` / `SELF_ROLES_MESSAGE_ID`  | `1576177660172967986` / `1576185512560165008` | Mensaje de self-roles                                                                 |
| `VERIFY_CHANNEL_ID` / `VERIFY_MESSAGE_ID`          | `1576187398704857170` / `1576187602175000620` | Mensaje con la reacción ✅ que da `Verified`                                          |
| `VERIFY_ROLE_ID`                                   | `1576187325220917320`                         | Rol que abre el servidor                                                              |
| `MAREA_APP_URL`                                    | —                                             | URL pública de Marea; comprueba el vínculo y manda el OAuth                           |
| `BOT_SHARED_SECRET`                                | —                                             | Secreto compartido con el Worker (`/api/discord/verify`)                              |
| `HONEYPOT_CHANNEL_ID` / `HONEYPOT_TIMEOUT_MINUTES` | `1576187398348476426` / `1440`                | Canal trampa y minutos de timeout                                                     |
| `SUGGESTIONS_CHANNEL_ID`                           | `1576165731203026944`                         | Votos e hilos                                                                         |
| `AUDIT_LOG_CHANNEL_ID`                             | `1576177712509358101`                         | Feed de auditoría                                                                     |
| `STAFF_CHANNEL_ID`                                 | `1576177716837748757`                         | Avisos al equipo                                                                      |
| `MEMBER_ROLE_ID` / `MOD_ROLE_ID`                   | `1576165671023415347` / `1576165672181039254` | Roles del servidor                                                                    |
| `MEMBER_INTENT` / `MESSAGE_CONTENT_INTENT`         | `true`                                        | Poner en `false` para arrancar sin un intent privilegiado que el portal tenga apagado |
| `AUTOMOD_*`                                        | ver `.env.example`                            | Límite de infracciones, ventana, timeout, términos, dominios y canales ignorados      |

## Dónde ejecutarlo

El Worker de Cloudflare no puede mantener una conexión de gateway, así que el bot va en un proceso
propio. Un bot no puede "parecer" conectado sin estarlo: el punto verde de Discord es literalmente
la sesión de gateway abierta, así que la única forma de que siempre se vea dentro es que siempre
haya un proceso corriendo (si se cae, desaparece de la lista de miembros en línea).

| Dónde                        | Cómo                                                                                              | Aguanta reinicios             |
| ---------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------- |
| Tu equipo                    | `npm start`                                                                                       | No                            |
| Tu equipo, con reinicio      | doble clic en `start-bot.cmd` (relanza el bot 10 s después de cada caída)                         | Mientras el PC esté encendido |
| Tu equipo, desde el arranque | acceso directo a `start-bot.cmd` en `shell:startup`                                               | Al iniciar sesión             |
| VPS o contenedor             | `docker build -t marea-bot . && docker run -d --restart unless-stopped --env-file .env marea-bot` | Sí, 24/7                      |
| VPS con pm2                  | `pm2 start index.js --name marea-bot && pm2 save`                                                 | Sí, con `pm2 startup`         |

El `Dockerfile` ya está en esta carpeta y no copia `.env`: pásale las variables con `--env-file` o
como secretos del host. Es la opción realista para que el bot esté siempre dentro, porque tu equipo
se apaga y el servidor debe seguir respondiendo a las reacciones del canal de verificación.

## Verificación vinculada a Marea

Antes de dar `Verified`, el bot pregunta al Worker `GET /api/discord/verify?discord_id=…` si esa
cuenta de Discord está vinculada a un perfil. El endpoint se autentica con `BOT_SHARED_SECRET`: el
valor debe ser el mismo en el proceso del bot y en las variables del Worker.

- Si la cuenta está vinculada, se da el rol como siempre.
- Si **no** lo está, el bot manda por DM el enlace de autorización (`MAREA_APP_URL/api/discord/join`),
  quita la reacción ✅ y deja un aviso en el canal de auditoría. Cuando la persona vincula y vuelve a
  reaccionar, entra.
- Si el endpoint no responde (Marea caída o sin configurar), el bot verifica igual para no dejar el
  servidor cerrado y lo anota en el log. Configura `MAREA_APP_URL` y `BOT_SHARED_SECRET` para que la
  comprobación sea real.
