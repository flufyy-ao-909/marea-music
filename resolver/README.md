# Marea audio resolver

YouTube bot-checks the address a stream is resolved from (`Sign in to confirm
you're not a bot`) and Cloudflare's addresses are on that list, so the Worker can
only resolve a handful of videos. This service runs on a machine with an ordinary
home connection: `yt-dlp` asks for the audio URL, a `bgutil` sidecar mints the PO
token YouTube wants, and the bytes are proxied back from here, because the token
and the signed URL both belong to this machine's IP.

```
phone ──HTTPS──► navegador de Cloudflare (Browser Run) ──► googlevideo
```

## 0. Resolutor en la nube (recomendado)

Las canciones nuevas las resuelve y guarda el propio Worker de Marea con el
navegador de Cloudflare (binding `BROWSER`, Browser Run): cuando una canción no
está guardada, el Worker abre una pestaña en Cloudflare, pide el audio AAC con un
cliente móvil, lo descarga desde la dirección del navegador y lo sube a
`/api/ingest`. No hace falta ningún PC encendido.

El broker y el poller de casa (secciones 3 y 4) quedan solo como respaldo
opcional si el navegador falla en ese momento.

## 1. Requisitos

- Docker + Docker Compose en el servidor (un HP pequeño con 1 GB de RAM sobra).
- Salida a internet normal, sin VPN.
- Puerto 8080 libre en loopback.

## 2. Arrancar

Con Docker:

```bash
cd resolver
cp .env.example .env
# pon un token largo y aleatorio, por ejemplo:
#   openssl rand -hex 24
docker compose up -d --build
docker compose logs -f resolver
```

En Windows sin Docker (yt-dlp con `python -m pip install --user -U yt-dlp`):

```powershell
cd resolver
copy .env.example .env
# en .env: YTDLP_BIN=python y YTDLP_PREFIX=-m yt_dlp
node --env-file=.env server.mjs
```

Comprobar que está vivo:

```bash
curl -s http://127.0.0.1:8080/health
# {"ok":true}
```

Y que resuelve y sirve audio de verdad (206 con `content-type: audio/mp4`):

```bash
TOKEN=$(grep RESOLVER_TOKEN .env | cut -d= -f2)
curl -s -D - -o /dev/null -r 0-1023 \
  "http://127.0.0.1:8080/stream?videoId=JseJETvMtHY&codec=aac&token=$TOKEN"
```

Si sale `502 unresolved`, mira los logs: el `message` dice qué cliente falló.

## 3. Modo recomendado: sin túnel (broker + poller)

El móvil no carga audio de fuera: Marea lo guarda y lo sirve desde su propia web.
El equipo de casa se conecta hacia fuera al broker (`resolver/broker/`), así que no
hace falta túnel, puerto abierto ni URL que cambie.

1. Desplegar el broker (una vez):

```bash
npx wrangler deploy --config resolver/broker/wrangler.jsonc
openssl rand -hex 24 | npx wrangler secret put AUTH_TOKEN --config resolver/broker/wrangler.jsonc
```

2. Secretos del Worker principal `marea`:

```
MAREA_BROKER_URL=https://marea-resolver.<tu-subdominio>.workers.dev
MAREA_BROKER_TOKEN=<el AUTH_TOKEN del broker>
MAREA_INGEST_TOKEN=<token aleatorio; el mismo que INGEST_TOKEN en resolver/.env>
```

3. En `resolver/.env`:

```
BROKER_URL=https://marea-resolver.<tu-subdominio>.workers.dev
BROKER_TOKEN=<el AUTH_TOKEN del broker>
WORKER_URL=https://marea.flufyy.workers.dev
INGEST_TOKEN=<el MAREA_INGEST_TOKEN>
```

4. Arrancar el poller (sustituye al servidor HTTP en este modo):

```bash
cd resolver
node --env-file=.env poller.mjs
```

Cuando llega una petición de una canción que no está guardada, el Worker la
encola en el broker, el poller la resuelve con `yt-dlp` desde la IP de casa y la
sube a `/api/ingest`. El Worker devuelve `/api/audio?id=<id>&wait=1`, que espera
la propagación y sirve el audio con rangos desde Marea. Después queda guardada:
si el equipo está apagado, las canciones ya guardadas siguen sonando.

## 4. Modo alternativo: túnel directo

### Túnel rápido (sin dominio ni cuenta)

```bash
ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -R 80:127.0.0.1:8080 serveo.net
```

Imprime una URL `https://<algo>.serveousercontent.com` que ya sirve el audio a
navegadores. Cambia cada vez que se reinicia el túnel: si cambia, actualiza
`MAREA_RESOLVER_URL` en el Worker. El túnel rápido de Cloudflare
(`cloudflared tunnel --url http://127.0.0.1:8080`) es otra opción, pero su DNS
puede tardar en publicarse.

Serveo anónimo caduca a los 10 minutos y pinggy muestra una página intermedia
a navegadores; para uso continuo, usa el modo sin túnel de arriba o un túnel con
dominio propio.

### Túnel con dominio propio (Cloudflare Tunnel)

El túnel solo resuelve el tráfico **de entrada**: las peticiones del resolutor a
YouTube siguen saliendo por la IP de casa, que es justo lo que hace que funcione.
No hace falta abrir puertos ni IP fija.

```bash
cloudflared tunnel login
cloudflared tunnel create marea-resolver
cloudflared tunnel route dns marea-resolver resolver.tudominio.com
```

`~/.cloudflared/config.yml`:

```yaml
tunnel: marea-resolver
credentials-file: /home/TU_USUARIO/.cloudflared/<id-del-tunel>.json
ingress:
  - hostname: resolver.tudominio.com
    service: http://localhost:8080
  - service: http_status:404
```

```bash
sudo cloudflared service install
curl -s https://resolver.tudominio.com/health
```

Alternativa sin Cloudflare: reenvío del 8080 en el router + DNS dinámico. Con el
token puesto, el servicio no queda abierto a cualquiera.

## 5. Conectarlo a Marea (modo túnel)

Dos variables en el Worker (`wrangler secret put` o el panel de Cloudflare):

```
MAREA_RESOLVER_URL=https://resolver.tudominio.com
MAREA_RESOLVER_TOKEN=<el mismo del .env>
```

Con `MAREA_RESOLVER_URL` puesta, `catalog.stream` devuelve directamente
`https://resolver.tudominio.com/stream?videoId=…&codec=…` y el `<audio>` del móvil
reproduce desde ahí: es un elemento normal, así que **sigue sonando con la
pantalla bloqueada**. Sin las variables todo sigue como ahora (Worker + iframe).

Notas:

- El token viaja en la URL del audio (es lo que permite que el móvil pida el
  stream sin pasar por el Worker). Si se filtra, cámbialo en `.env` y en el
  Worker.
- Consumo: 128-160 kbps por oyente, desde tu conexión de casa.
- El servicio cachea la URL resuelta una hora y la renueva sola si YouTube
  responde 403/410.

## 6. Si sigue el muro

`Sign in to confirm you're not a bot` con el token generado significa que la IP de
casa también está marcada (raro, pero pasa con CGNAT): en ese caso hay que pasar
cookies de una cuenta, o cambiar de fuente de audio.
