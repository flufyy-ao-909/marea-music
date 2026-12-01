/**
 * Contador público de plazas de Fundador. Vive en un único mensaje del canal,
 * que se edita en su sitio (y se vuelve a publicar solo si desapareció), así
 * que la gente ve un número, no un hilo de avisos.
 */
const STORAGE_KEY = "founders";
const FOUNDER_TOTAL = 100;

function progressBar(claimed, total, size = 20) {
  const filled = Math.max(0, Math.min(size, Math.round((claimed / total) * size)));
  return `${"█".repeat(filled)}${"░".repeat(size - filled)}`;
}

export function createFounderCounter({ rest, config, storage }) {
  /** Lee el recuento de la web; null si Marea no contesta o no lo sabe. */
  async function readStats() {
    if (!config.appUrl) return null;
    try {
      const response = await fetch(new URL("/api/launch", config.appUrl), {
        headers: config.sharedSecret ? { "x-bot-secret": config.sharedSecret } : {},
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) return null;
      const data = await response.json().catch(() => null);
      if (!data || typeof data.founders_left !== "number") return null;
      return data;
    } catch {
      return null;
    }
  }

  function render(stats) {
    const total = stats.founder_total || FOUNDER_TOTAL;
    const left = Math.max(0, Math.min(total, stats.founders_left));
    const claimed = Math.max(0, total - left);
    const every = config.foundersRefreshMinutes;

    if (left === 0) {
      return [
        "**Founder accounts — full**",
        `\`${progressBar(total, total)}\` ${total}/${total} claimed`,
        "",
        `Every founding slot is taken. The first ${total} accounts keep the **Fundador** badge forever.`,
        `Meet them: ${config.appUrl}/launch`,
      ].join("\n");
    }

    return [
      `**Founder accounts — ${left} of ${total} left**`,
      `\`${progressBar(claimed, total)}\` ${claimed} claimed · ${left} left`,
      "",
      `The first ${total} accounts keep the **Fundador** badge forever. Counter refreshes itself every ${every} min.`,
      `Claim a slot: ${config.appUrl}/launch`,
    ].join("\n");
  }

  async function refresh(force = false) {
    const saved = (await storage.get(STORAGE_KEY)) ?? null;
    const every = config.foundersRefreshMinutes * 60_000;
    if (!force && saved && Date.now() - (saved.at ?? 0) < every) {
      return { ok: true, skipped: true, left: saved.left ?? null, messageId: saved.messageId ?? null };
    }

    const stats = await readStats();
    if (!stats) return { ok: false, reason: "stats_unavailable", left: saved?.left ?? null };

    const content = render(stats);
    const channelId = config.foundersChannelId;
    let messageId = config.foundersMessageId || saved?.messageId || null;

    if (messageId && saved?.content === content) {
      await storage.put(STORAGE_KEY, { ...saved, at: Date.now(), left: stats.founders_left });
      return { ok: true, unchanged: true, left: stats.founders_left, messageId };
    }

    if (messageId) {
      const edited = await rest
        .editMessage(channelId, messageId, { content, allowed_mentions: { parse: [] } })
        .then(() => true)
        .catch((error) => {
          // El mensaje se borró o el canal cambió: se publica uno nuevo.
          console.warn(`[marea-bot] No se pudo editar el contador de fundadores: ${error.message}`);
          return false;
        });
      if (!edited) messageId = null;
    }

    if (!messageId) {
      try {
        const message = await rest.sendMessage(channelId, {
          content,
          allowed_mentions: { parse: [] },
        });
        messageId = message?.id ?? null;
        if (messageId) {
          await rest
            .pinMessage(channelId, messageId)
            .catch((error) => console.warn(`[marea-bot] No se pudo fijar el contador: ${error.message}`));
        }
      } catch (error) {
        console.warn(`[marea-bot] No se pudo publicar el contador de fundadores: ${error.message}`);
        return { ok: false, reason: "send_failed", left: stats.founders_left };
      }
    }

    await storage.put(STORAGE_KEY, {
      at: Date.now(),
      left: stats.founders_left,
      claimed: stats.founders_claimed,
      messageId,
      content,
    });

    return {
      ok: true,
      left: stats.founders_left,
      claimed: stats.founders_claimed,
      messageId,
    };
  }

  async function snapshot() {
    return (await storage.get(STORAGE_KEY)) ?? null;
  }

  return { refresh, snapshot };
}
