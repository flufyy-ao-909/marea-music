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

## Operación

- El objeto se despierta solo cada minuto (alarma) y cada 5 (cron); si el
  socket cae, reanuda con `RESUME` y conserva la sesión en almacenamiento.
- Logs: `npx wrangler tail marea-bot-edge`.
- El bot de Node en `bot/` queda como respaldo manual. **No lo arranques a la
  vez**: dos conexiones con el mismo token compiten y duplican acciones.
