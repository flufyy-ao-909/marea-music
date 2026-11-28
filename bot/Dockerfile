# Bot de Marea para un host siempre encendido (VPS, Railway, Fly, Render...).
# El Worker de Cloudflare no sirve: necesita una conexión de gateway persistente.
FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

# Un bot no expone puertos; solo mantiene el gateway abierto.
ENV NODE_ENV=production
CMD ["node", "index.js"]
