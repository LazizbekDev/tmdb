import User from "#model/User.js";
import { generateHeader } from "#controllers/list/formatList.js";
import { checkUserMembership } from "#controllers/start.js";
import { suggestMovie } from "#controllers/suggestion.js";
import { helpKeyboard, helpText } from "#utilities/messages/helpMessage.js";
import { openedContentHeader } from "#utilities/messages/openedContentMessage.js";
import { buildSettingsKeyboard, settingsText } from "#utilities/messages/settingsMessage.js";
import { trendingMessage } from "#utilities/messages/trendingMessage.js";
import { adminPanelRow } from "#utilities/publicUrl.js";
import { sendReferralPage } from "#utilities/referralPage.js";
import { formatBrief } from "#utilities/stats/brief.js";
import { buildOverview } from "#utilities/stats/overview.js";
import { getTrendingContent } from "#utilities/trending.js";
import { checkIsAdmin, handlePagination } from "#utilities/utilities.js";

const NO_PERMISSION = "Sizda bu amalni bajarish uchun ruxsat yo‘q.";

const replyHtml = (ctx, text, keyboard) =>
  ctx.reply(text, { parse_mode: "HTML", reply_markup: { inline_keyboard: keyboard } });

async function help(ctx) {
  const isMember = await checkUserMembership(ctx.from.id);
  const text = helpText({
    botUsername: process.env.BOT_USERNAME,
    channelUsername: process.env.CHANNEL_USERNAME,
    isMember,
  });
  await ctx.reply(text, { parse_mode: "HTML", reply_markup: helpKeyboard({ isMember }) });
}

async function trending(ctx) {
  const items = await getTrendingContent(5, 7);
  if (items.length === 0) {
    return ctx.reply("No trending content found for this week.");
  }
  const { text, keyboard } = trendingMessage(items, "Check out what everyone is watching! 🍿");
  await replyHtml(ctx, text, keyboard);
}

async function watchlist(ctx) {
  const user = await User.findOne({ telegramId: String(ctx.from.id) }).select("savedMovies").lean();
  if (!user?.savedMovies?.length) {
    return ctx.reply("Sizda hech qanday saqlangan filmlar yoki seriallar yo‘q.");
  }
  await handlePagination(ctx, 1, {
    query: { _id: { $in: user.savedMovies } },
    prefix: "watch_list_",
    header: generateHeader,
  });
}

async function settings(ctx) {
  const user = await User.findOne({ telegramId: String(ctx.from.id) });
  if (!user) {
    return ctx.reply("User not found.");
  }
  await replyHtml(ctx, settingsText(user), buildSettingsKeyboard(user));
}

async function showOpenedContent(ctx) {
  if (!checkIsAdmin(ctx)) {
    return ctx.reply(NO_PERMISSION);
  }
  const [rawId, rawPage] = ctx.message.text.split(" ").slice(1);
  if (!rawId) {
    return ctx.reply("Iltimos, foydalanuvchi ID’sini kiriting. Masalan: /show 1622899126");
  }
  const userId = parseInt(rawId, 10);
  if (isNaN(userId)) {
    return ctx.reply("Foydalanuvchi ID’si raqam bo‘lishi kerak.");
  }
  await handlePagination(ctx, parseInt(rawPage, 10) || 1, {
    query: { accessedBy: String(userId) },
    prefix: `show_${userId}_`,
    header: openedContentHeader(userId),
  });
}

// Qisqa xulosa va panel tugmasi. To'liq statistika va boshqaruv panelda.
async function stat(ctx) {
  if (!checkIsAdmin(ctx)) {
    return ctx.reply(NO_PERMISSION);
  }
  await ctx.sendChatAction("typing");
  await replyHtml(ctx, formatBrief(await buildOverview(7)), adminPanelRow());
}

export function handleCommands(bot) {
  bot.command("help", help);
  bot.command("invite", (ctx) => sendReferralPage(ctx));
  bot.command("trending", trending);
  bot.command("list", (ctx) => handlePagination(ctx, 1, { prefix: "page_", header: generateHeader }));
  bot.command("watchlist", watchlist);
  bot.command("settings", settings);
  bot.command("show", showOpenedContent);
  bot.command(["stat", "admin"], stat);
  bot.command("suggest", (ctx) => suggestMovie(bot, ctx.from.id));
}
