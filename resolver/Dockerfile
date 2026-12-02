FROM node:22-bookworm-slim

# yt-dlp resolves the audio URL; the bgutil plugin asks the sidecar for a PO
# token. No ffmpeg: we only want the direct URL, not a muxed file.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-pip ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && python3 -m pip install --no-cache-dir --break-system-packages -U yt-dlp bgutil-ytdlp-pot-provider

WORKDIR /app
COPY server.mjs .
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server.mjs"]
