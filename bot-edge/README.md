# marea-bot-edge

El bot de Discord de Marea corriendo en Cloudflare: un Durable Object mantiene
el WebSocket al gateway y las features actúan por REST. No depende de ninguna
máquina encendida.

## Desplegar

```bash
npx wrangler secret put DISCORD_TOKEN --config bot-edge/wrangler.jsonc
npx wrangler deploy --config bot-edge/wrangler.jsonc
```

Variables en `wrangler.jsonc`: `DISCORD_GUILD_ID`, `MAREA_APP_URL`,
`MESSAGE_CONTENT_INTENT`. Secretos: `DISCORD_TOKEN` y, si Marea lo exige,
`BOT_SHARED_SECRET`.

## Comprobar

```bash
curl https://marea-bot-edge.flufyy.workers.dev/status
```

`ready: true` y `session: true` significan gateway conectado. `lastEventAt`
avanza con cada evento recibido. `/ensure` fuerza una reconexión.

## Aviso de caída

Cada 5 minutos el cron llama a `/watchdog`. Si el socket está cerrado, la
sesión no está lista o el gateway lleva 3 min sin enviar nada:

1. reconecta y, si no lo consigue, publica un aviso en `#staff` mencionando al
   rol Moderador y al dueño del servidor;
2. manda un DM al dueño (es la notificación que suena de verdad);
3. no repite el aviso hasta 30 min después, y avisa cuando vuelve, con la
   duración de la caída.

Prueba sin tocar el servicio: `curl ".../watchdog?simulate=down"` y después
`curl ".../watchdog"` (aviso y recuperación reales al canal y al DM).

## Operación

- El objeto se despierta solo cada minuto (alarma) y cada 5 (cron); si el
  socket cae, reanuda con `RESUME` y conserva la sesión en almacenamiento.
- Tras un deploy, el objeto vivo puede seguir con el código anterior: aplica el
  cambio con `curl -X POST https://marea-bot-edge.flufyy.workers.dev/restart`.
- Logs: `npx wrangler tail marea-bot-edge`.
- El bot de Node en `bot/` queda como respaldo manual. **No lo arranques a la
  vez**: dos conexiones con el mismo token compiten y duplican acciones.
