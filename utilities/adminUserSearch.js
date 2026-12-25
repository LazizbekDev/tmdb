import User from "#model/User.js";
import { escapeRegex } from "#utilities/text.js";
import { escapeHtml } from "#utilities/text.js";

export function isAdminFrom(from) {
  if (!from) {
    return false;
  }
  // ADMIN bo'sh bo'lsa username'siz user admin bo'lib qolmasin
  const adminUsername = process.env.ADMIN?.toLowerCase();
  return (
    from.id === parseInt(process.env.ADMIN_ID, 10) ||
    (Boolean(adminUsername) && from.username?.toLowerCase() === adminUsername)
  );
}

export function parseUserSearchQuery(raw) {
  const q = String(raw || "").trim();
  if (/^u(\s|$)/i.test(q)) {
    return q.replace(/^u\s*/i, "").trim();
  }
  if (/^user:/i.test(q)) {
    return q.replace(/^user:/i, "").trim();
  }
  return null;
}

export function formatUserCard(user) {
  const name = user.firstName || "User";
  const username = user.username ? `@${user.username}` : "—";
  const status = [];
  if (user.isBlocked) {
    status.push("BLOCKED");
  }
  if (user.leftTheBot) {
    status.push("left bot");
  }
  if (user.inActive) {
    status.push("inactive");
  }
  if (user.isSubscribed) {
    status.push("subscribed");
  }
  const statusLine = status.length ? status.join(" · ") : "active";

  return `<b>User profile</b>

👤 <a href="tg://user?id=${user.telegramId}">${escapeHtml(name)}</a>
🔗 Username: ${username}
🆔 ID: <code>${user.telegramId}</code>
📊 Accesses: ${user.accessCount || 0} · Saved: ${(user.savedMovies || []).length}
🏷 Status: <b>${statusLine}</b>`;
}

export function userActionKeyboard(user) {
  const id = user.telegramId;
  const rows = [
    [{ text: "Chat", callback_data: `chat_with_${id}` }],
    [
      {
        text: "Opened content",
        callback_data: `show_${id}_1_new`,
      },
    ],
  ];

  if (user.isBlocked) {
    rows.push([{ text: "Unblock", callback_data: `admin_unblock_${id}` }]);
  } else {
    rows.push([{ text: "Block", callback_data: `admin_block_${id}` }]);
  }

  return { inline_keyboard: rows };
}

export async function searchUsersForAdmin(term, limit = 10) {
  if (!term) {
    return User.find()
      .sort({ lastAccessed: -1 })
      .limit(limit)
      .lean();
  }

  const safe = escapeRegex(term);
  const or = [
    { firstName: { $regex: safe, $options: "i" } },
    { username: { $regex: safe, $options: "i" } },
    { telegramId: { $regex: safe, $options: "i" } },
  ];

  if (/^\d+$/.test(term)) {
    or.push({ telegramId: term });
  }

  return User.find({ $or: or }).sort({ lastAccessed: -1 }).limit(limit).lean();
}

export async function setUserBlocked(telegramId, blocked) {
  return User.findOneAndUpdate(
    { telegramId: String(telegramId) },
    { $set: { isBlocked: Boolean(blocked) } },
    { new: true }
  );
}

export const BLOCKED_USER_REPLY =
  "<b>Access restricted</b>\n\nYour access to this bot has been restricted. If you believe this is a mistake, contact support via the channel.";

export async function rejectIfBlocked(ctx, from = ctx.from) {
  if (!from || isAdminFrom(from)) {
    return false;
  }
  const user = await User.findOne({ telegramId: String(from.id) }).select("isBlocked");
  if (!user?.isBlocked) {
    return false;
  }
  if (typeof ctx.answerCbQuery === "function" && ctx.callbackQuery) {
    await ctx.answerCbQuery("Access restricted.", { show_alert: true });
  }
  if (typeof ctx.reply === "function") {
    await ctx.reply(BLOCKED_USER_REPLY, { parse_mode: "HTML" });
  }
  return true;
}
