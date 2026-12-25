import User from "#model/User.js";
import {
  checkIsAdmin,
  findContentById,
  generateInteractiveKeyboard,
  getWatchlistToggleButton,
} from "#utilities/utilities.js";

// Reaksiyadan keyin qaytadan chiziladigan tugmalar: eskisi saqlansa ikki marta chiqadi
const REBUILT_PREFIXES = [
  "reaction_",
  "save_later_",
  "remove_later_",
  "delete_",
  "update_",
  "mlink_",
  "link_ask_",
  "unlink_movie_",
  "check_membership",
  "settings_",
  "request_",
  "add_episode_",
  "manage_episodes_",
  "series_update_done",
];

const isRebuilt = (button) =>
  button.switch_inline_query_current_chat !== undefined ||
  Boolean(button.web_app) ||
  REBUILT_PREFIXES.some((prefix) => button.callback_data?.startsWith(prefix));

// Sahifa va epizod tugmalari qoladi
const preservedRows = (ctx) =>
  (ctx.callbackQuery.message?.reply_markup?.inline_keyboard || []).filter((row) => !row.some(isRebuilt));

async function redrawKeyboard(ctx, content, selected, answer) {
  const user = await User.findOne({ telegramId: String(ctx.from.id) }).select("savedMovies").lean();
  const isInWatchlist = user?.savedMovies?.includes(String(content._id));
  const keyboard = await generateInteractiveKeyboard(ctx, content, isInWatchlist, checkIsAdmin(ctx), selected);
  await ctx.answerCbQuery(answer);
  try {
    await ctx.editMessageReplyMarkup({ inline_keyboard: [...preservedRows(ctx), ...keyboard] });
  } catch (error) {
    // Tanlangan tugma yana bosilgan: klaviatura o'zgarmaydi, bu xato emas
    if (!/message is not modified/i.test(error.description || "")) {
      throw error;
    }
  }
}

async function markLiked(ctx) {
  const contentId = ctx.match[1];
  const content = await findContentById(contentId);
  if (!content) {
    return ctx.answerCbQuery("Content not found.");
  }
  await User.updateOne(
    { telegramId: String(ctx.from.id) },
    { $addToSet: { likedMovies: contentId }, $pull: { rejectedMovies: contentId } }
  );
  await redrawKeyboard(ctx, content, "liked", "👍 We’ll keep finding picks like this for you.");
}

async function markNotForMe(ctx) {
  const contentId = ctx.match[1];
  const content = await findContentById(contentId);
  if (!content) {
    return ctx.answerCbQuery("Content not found.");
  }
  await User.updateOne(
    { telegramId: String(ctx.from.id) },
    { $addToSet: { rejectedMovies: contentId }, $pull: { savedMovies: contentId, likedMovies: contentId } }
  );
  await redrawKeyboard(ctx, content, "not_me", "👎 We won’t suggest this one again.");
}

async function saveForLater(ctx) {
  const contentId = ctx.match[1];
  if (!(await findContentById(contentId))) {
    return ctx.answerCbQuery("Movie not found.");
  }
  const result = await User.updateOne(
    { telegramId: String(ctx.from.id) },
    { $addToSet: { savedMovies: contentId } }
  );
  if (!result.matchedCount) {
    return ctx.answerCbQuery("User not found.");
  }
  if (!result.modifiedCount) {
    return ctx.answerCbQuery("This movie is already saved.");
  }
  await ctx.answerCbQuery("Movie saved for later viewing.");
  await ctx.editMessageReplyMarkup(getWatchlistToggleButton(contentId, true));
}

async function removeFromWatchlist(ctx) {
  const contentId = ctx.match[1];
  const result = await User.updateOne({ telegramId: String(ctx.from.id) }, { $pull: { savedMovies: contentId } });
  if (!result.matchedCount) {
    return ctx.answerCbQuery("User not found.");
  }
  if (!result.modifiedCount) {
    return ctx.answerCbQuery("This movie is not in your watchlist.");
  }
  await ctx.answerCbQuery("Removed from Watch List!");
  await ctx.editMessageReplyMarkup(getWatchlistToggleButton(contentId, false));
}

export default function registerReactions(bot) {
  bot.action(/^reaction_liked_([a-f0-9]{24})$/, markLiked);
  bot.action(/^reaction_not_me_([a-f0-9]{24})$/, markNotForMe);
  bot.action(/^save_later_([a-f0-9]{24})$/, saveForLater);
  bot.action(/^remove_later_([a-f0-9]{24})$/, removeFromWatchlist);
}
