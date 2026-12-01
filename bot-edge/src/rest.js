/** Cliente mínimo de la API REST de Discord para el runtime de Workers. */
const BASE = "https://discord.com/api/v10";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createRest(token) {
  async function call(method, path, body) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await fetch(BASE + path, {
        method,
        headers: {
          Authorization: `Bot ${token}`,
          "Content-Type": "application/json",
          "User-Agent": "DiscordBot (https://marea.me, 1.0)",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });

      if (response.status === 429) {
        const data = await response.json().catch(() => ({}));
        await sleep(Math.ceil((Number(data.retry_after) || 1) * 1000) + 250);
        continue;
      }

      if (response.status === 204) return null;

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(`${method} ${path} -> ${response.status} ${text.slice(0, 200)}`);
      }

      return response.json();
    }

    throw new Error(`${method} ${path} -> rate limited`);
  }

  const encode = encodeURIComponent;

  return {
    call,

    sendMessage(channelId, payload) {
      return call("POST", `/channels/${channelId}/messages`, payload);
    },

    editMessage(channelId, messageId, payload) {
      return call("PATCH", `/channels/${channelId}/messages/${messageId}`, payload);
    },

    pinMessage(channelId, messageId) {
      return call("PUT", `/channels/${channelId}/pins/${messageId}`);
    },

    deleteMessage(channelId, messageId) {
      return call("DELETE", `/channels/${channelId}/messages/${messageId}`);
    },

    addReaction(channelId, messageId, emoji) {
      return call("PUT", `/channels/${channelId}/messages/${messageId}/reactions/${encode(emoji)}/@me`);
    },

    removeUserReaction(channelId, messageId, emoji, userId) {
      return call("DELETE", `/channels/${channelId}/messages/${messageId}/reactions/${encode(emoji)}/${userId}`);
    },

    reactionUsers(channelId, messageId, emoji, after) {
      const query = `?limit=100${after ? `&after=${after}` : ""}`;
      return call("GET", `/channels/${channelId}/messages/${messageId}/reactions/${encode(emoji)}${query}`);
    },

    getMessage(channelId, messageId) {
      return call("GET", `/channels/${channelId}/messages/${messageId}`);
    },

    startThread(channelId, messageId, name) {
      return call("POST", `/channels/${channelId}/messages/${messageId}/threads`, {
        name,
        auto_archive_duration: 10_080,
      });
    },

    getGuild(guildId) {
      return call("GET", `/guilds/${guildId}?with_counts=true`);
    },

    guildChannels(guildId) {
      return call("GET", `/guilds/${guildId}/channels`);
    },

    guildRoles(guildId) {
      return call("GET", `/guilds/${guildId}/roles`);
    },

    guildMember(guildId, userId) {
      return call("GET", `/guilds/${guildId}/members/${userId}`);
    },

    addRole(guildId, userId, roleId, reason) {
      return call(
        "PUT",
        `/guilds/${guildId}/members/${userId}/roles/${roleId}`,
        undefined,
      ).catch((error) => {
        throw new Error(reason ? `${error.message} (${reason})` : error.message);
      });
    },

    removeRole(guildId, userId, roleId) {
      return call("DELETE", `/guilds/${guildId}/members/${userId}/roles/${roleId}`);
    },

    timeoutMember(guildId, userId, minutes, reason) {
      const until = new Date(Date.now() + minutes * 60 * 1000).toISOString();
      return call("PATCH", `/guilds/${guildId}/members/${userId}`, {
        communication_disabled_until: until,
        reason,
      });
    },

    async directMessage(userId, payload) {
      const channel = await call("POST", "/users/@me/channels", { recipient_id: userId });
      return call("POST", `/channels/${channel.id}/messages`, payload);
    },
  };
}
