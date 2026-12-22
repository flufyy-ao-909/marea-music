# Comunidad y bot de Discord

El servidor **Marea Music** es la comunidad del proyecto. Además, la misma aplicación del Discord Developer Portal actúa como cliente OAuth (acceso a Marea y verificación de la cuenta) y como bot (verificación, automoderación y registro de actividad).

**Servidor:** `Marea Music` (`1575554789453070530`) · **Invitación permanente:** <https://discord.gg/7XbMwPkvQ8>

## Configuración de OAuth y bot

1. **OAuth2 → Redirects**: añade `https://<ref>.supabase.co/auth/v1/callback` y `https://<tu-dominio>/api/discord/join`.
2. Scopes: `identify`, `email`, `guilds`, `guilds.join`.
3. Invita el bot con `CREATE_INSTANT_INVITE` y `MANAGE_GUILD` si quieres gestionar roles.
4. Copia el Client ID/Secret (OAuth2) y el token del bot (Bot) como secretos del Worker (`DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID` y, si quieres rol automático, `DISCORD_MEMBER_ROLE_ID`).

Supabase no conserva el token de Discord del usuario, así que la incorporación automática al servidor ocurre en `/api/discord/join`: un callback del Worker que llama a `guilds.join` con el token del bot y vuelve a `/settings?discord=joined|already|error|unconfigured`. Sin los secretos, el botón queda desactivado y el resto de la app funciona igual.

## Roles del servidor

| Elemento | Valor |
| --- | --- |
| `DISCORD_GUILD_ID` | `1575554789453070530` |
| `DISCORD_MEMBER_ROLE_ID` (`Miembro`, se da al entrar) | `1576165671023415347` |
| Rol `Colaborador` | `1576165672189300948` |
| Rol `Moderador` (moderar mensajes y miembros) | `1576165672181039254` |
| Rol `Verified` (abre el servidor tras verificarse) | `1576187325220917320` |
| Roles de self-roles (`Beta Tester`, `Announcements`, `Recommendations`) | `1576178014432264195`, `1576178013324841154`, `1576178013681360906` |

## Canales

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

## Verificación y honeypot

El servidor está cerrado hasta que cada persona se verifica:

| Pieza | Cómo funciona |
| --- | --- |
| `✅・verify` (`1576187398704857170`) | Único canal público con el mensaje de verificación (`1576187602175000620`, en inglés/español/ruso). Una reacción ✅ da el rol `Verified` y aparecen todas las categorías. |
| `📜・rules` | Visible sin verificar para que las reglas se lean antes de entrar. |
| `🍯・spam-trap` (`1576187398348476426`) | Honeypot: lo ven solo las cuentas sin `Verified` y cualquiera que escriba ahí se lleva el mensaje borrado y un timeout de 24 h con su `[MOD]` en el feed. |

En Discord, las cinco categorías visibles tienen `Ver canal` denegado para `@everyone` y concedido a `Verified`; quien entra sin el rol solo ve esos tres canales. El dueño y los administradores siguen viéndolo todo.

## Bot del servidor

`bot/` es un proceso Node con `discord.js` que mantiene el gateway y ejecuta los flujos: verificación por reacción, honeypot, bienvenida y rol al entrar, automoderación con aviso y timeout, votos e hilo en las sugerencias, self-roles por reacción y el feed `[JOIN]`/`[MOD]`/`[SUGGESTION]` en `#📋・audit-logs`. Instrucciones, permisos y variables en [`bot/README.md`](../bot/README.md). El Worker no puede mantener esa conexión, así que el bot se ejecuta aparte.

Ajustes manuales que Discord no deja hacer a un bot sin `Administrador`: subir el rol `Programando` por encima de `Miembro`, `Verified` y los roles de self-roles en **Roles**, y activar los *Privileged Gateway Intents* de miembros y contenido de mensajes en el portal. Para darle administrador hay que reautorizarlo desde el enlace del `bot/README.md` (`permissions=8`): el rol de un bot es gestionado y la API lo rechaza.
