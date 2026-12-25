import User from "#model/User.js";
import { generateHeader } from "#controllers/list/formatList.js";
import { checkUserMembership, startMessage } from "#controllers/start.js";
import { textQuery } from "#utilities/catalogSearch.js";
import { openedContentHeader } from "#utilities/messages/openedContentMessage.js";
import { trendingMessage } from "#utilities/messages/trendingMessage.js";
import { confirmReferral } from "#utilities/referral.js";
import { sendReferralPage } from "#utilities/referralPage.js";
import { lastSearch } from "#utilities/searchState.js";
import { getWeeklyTrendingItems } from "#utilities/trending.js";
import { handlePagination } from "#utilities/utilities.js";

// Tugma: <prefiks><sahifa>_<saralash>. Eski tugmalarda saralash bo'lmasligi mumkin.
const pageAndSort = (page, sort = "new") => ({ page: parseInt(page, 10), sort });

const showList = (prefix, header) => (ctx) => {
  const { page, sort } = pageAndSort(ctx.match[1], ctx.match[2]);
  return handlePagination(ctx, page, { prefix, header, sort });
};

async function showSearchPage(ctx) {
  const { page, sort } = pageAndSort(ctx.match[1], ctx.match[2]);
  const query = lastSearch.get(ctx.from.id) || (ctx.session.query && textQuery(ctx.session.query));
  if (!query) {
    await ctx.answerCbQuery();
    await ctx.reply("Search term not found in session. Please try again.");
    return;
  }
  await handlePagination(ctx, page, { query, prefix: "search_list_", sort });
}

async function showWatchlist(ctx) {
  const { page, sort } = pageAndSort(ctx.match[1], ctx.match[2]);
  const user = await User.findOne({ telegramId: String(ctx.from.id) }).select("savedMovies").lean();
  if (!user?.savedMovies?.length) {
    return ctx.answerCbQuery("Sizda saqlangan kontent yo'q.", { show_alert: true });
  }
  const query = { _id: { $in: user.savedMovies } };
  await handlePagination(ctx, page, { query, prefix: "watch_list_", header: generateHeader, sort });
}

async function showOpenedContent(ctx) {
  const userId = ctx.match[1];
  const { page, sort } = pageAndSort(ctx.match[2], ctx.match[3]);
  await handlePagination(ctx, page, {
    query: { accessedBy: userId },
    prefix: `show_${userId}_`,
    header: openedContentHeader(userId),
    sort,
  });
}

async function showTrending(ctx) {
  const items = await getWeeklyTrendingItems({ limit: 3, days: 7 });
  if (items.length === 0) {
    return ctx.answerCbQuery("No trending content found for this week.");
  }
  const { text, keyboard } = trendingMessage(items, "These are the most engaged picks from this week. 🍿");
  await ctx.reply(text, { parse_mode: "HTML", reply_markup: { inline_keyboard: keyboard } });
  await ctx.answerCbQuery();
}

async function verifyMembership(ctx) {
  if (!(await checkUserMembership(ctx.from.id))) {
    return ctx.answerCbQuery("Please join the channel and try again!", { show_alert: true });
  }

  await User.updateOne({ telegramId: String(ctx.from.id) }, { $set: { isSubscribed: true } });
  await confirmReferral(ctx.telegram, ctx.from.id);
  await ctx.answerCbQuery("Verified.");
  // Asl xabar matnli bo'lmasa tahrirlab bo'lmaydi
  await ctx
    .editMessageText("<b>Access unlocked</b>\n\nYou're verified. Welcome to the full archive.", { parse_mode: "HTML" })
    .catch(() => {});
  await startMessage(ctx);
}

async function showReferralPage(ctx) {
  await ctx.answerCbQuery();
  await sendReferralPage(ctx);
}

export default function registerBrowse(bot) {
  bot.action(/^list_page_(\d+)_(\w+)$/, showList("list_page_"));
  bot.action(/^page_(\d+)(?:_(\w+))?$/, showList("page_", generateHeader));
  bot.action(/^search_list_(\d+)_(\w+)$/, showSearchPage);
  bot.action(/^watch_list_(\d+)(?:_(\w+))?$/, showWatchlist);
  bot.action(/^show_(\d+)_(\d+)(?:_(\w+))?$/, showOpenedContent);
  bot.action("trending_list", showTrending);
  bot.action("check_membership", verifyMembership);
  bot.action("referral_info", showReferralPage);
}
