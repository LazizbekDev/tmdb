import Feedback from "#model/Feedback.js";
import User from "#model/User.js";
import { isAdminFrom } from "#utilities/adminUserSearch.js";
import { isGoneError } from "#utilities/blockedUsers.js";
import { escapeHtml } from "#utilities/text.js";

const ADMIN_ONLY = "Sorry, this feature only for admin";
const USER_GONE = "Sorry, this user blocked the bot!";

async function sendReply(ctx) {
  if (!isAdminFrom(ctx.from)) {
    return ctx.reply(ADMIN_ONLY);
  }

  const [userId, ...words] = ctx.message.text.split(" ").slice(1);
  const text = words.join(" ");
  if (!userId || !text) {
    return ctx.reply("Please use the correct format: /reply <user_id> <message>");
  }

  const user = await User.findOne({ telegramId: userId }).select("leftTheBot").lean();
  if (!user) {
    return ctx.reply("User not found.");
  }
  if (user.leftTheBot) {
    return ctx.reply(USER_GONE);
  }

  try {
    await ctx.telegram.sendMessage(userId, `Admin's reply: ${text}`);
  } catch (error) {
    if (isGoneError(error)) {
      return ctx.reply(USER_GONE);
    }
    throw error;
  }

  await Feedback.updateMany({ userId, replied: false }, { replied: true });
  await ctx.reply("Your reply has been sent.");
}

async function listUnanswered(ctx) {
  if (!isAdminFrom(ctx.from)) {
    return ctx.reply(ADMIN_ONLY);
  }

  const messages = await Feedback.find({ replied: false }).lean();
  for (const { userId, username, message } of messages) {
    const sender = username ? `@${username}` : `User ID: <code>${userId}</code>`;
    await ctx.reply(
      `👤from ${sender}\n\n📝<i>${escapeHtml(message)}</i>\n\nℹ️ to reply: <code>/reply ${userId} Thanks for your feedback ☺️</code>`,
      { parse_mode: "HTML" }
    );
  }
}

export default function replyToUser(bot) {
  bot.command("reply", sendReply);
  bot.command("messages", listUnanswered);
}
