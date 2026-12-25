import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import User from "#model/User.js";
import { checkUserMembership } from "#controllers/start.js";
import { sendUnlockReaction } from "#utilities/aiReaction.js";
import { allowContent } from "#utilities/dailyLimit.js";
import { freeLimit, sendHardGate } from "#utilities/messages/membershipMessage.js";
import { countGuestAccess, recordMovieAccess } from "#utilities/movieAccess.js";
import { generateSeriesKeyboard } from "#utilities/seriesNav.js";
import { checkIsAdmin, generateInteractiveKeyboard, reactionOf } from "#utilities/utilities.js";
import { escapeHtml } from "#utilities/text.js";

async function findOrCreateUser(from) {
  const user = await User.findOne({ telegramId: from.id });
  return user || User.create({ telegramId: from.id, firstName: from.first_name, username: from.username || "" });
}

const showVideo = (ctx, media, caption, keyboard) =>
  ctx.editMessageMedia(
    { type: "video", media, caption, parse_mode: "HTML" },
    { reply_markup: { inline_keyboard: keyboard } }
  );

// Oldingi/keyingi qism: xabardagi video shu yerning o'zida almashadi
async function openLinkedMovie(ctx) {
  const movie = await Movie.findById(ctx.match[1]);
  if (!movie) {
    return ctx.answerCbQuery("Film topilmadi.", { show_alert: true });
  }

  const isAdmin = checkIsAdmin(ctx);
  const [isMember, user] = await Promise.all([checkUserMembership(ctx.from.id), findOrCreateUser(ctx.from)]);

  const openedBefore = movie.accessedBy?.includes(String(ctx.from.id));
  if (!isMember && user.accessCount >= freeLimit() && !openedBefore) {
    await ctx.answerCbQuery("Membership required.", { show_alert: true });
    return sendHardGate(ctx);
  }
  if (!(await allowContent(ctx, user, movie._id, isAdmin))) {
    return;
  }

  const isFirstAccess = await recordMovieAccess({ content: movie, user, from: ctx.from, ctx });
  await ctx.answerCbQuery(movie.name);

  const isInWatchlist = user.savedMovies?.includes(String(movie._id));
  const keyboard = await generateInteractiveKeyboard(ctx, movie, isInWatchlist, isAdmin, reactionOf(user, movie._id));
  await showVideo(
    ctx,
    movie.movieUrl,
    `🎬 <b>${escapeHtml(movie.name.toUpperCase())}</b>\n\n<i>${escapeHtml(movie.caption || "")}</i>`,
    keyboard
  );

  if (!isFirstAccess) {
    return;
  }
  // Kutilmaydi: AI javobi sekin, xatoni o'zi ushlaydi
  sendUnlockReaction(ctx, movie, user, ctx.callbackQuery.message?.message_id);
  if (!isMember) {
    await countGuestAccess(ctx, user);
  }
}

async function openEpisode(ctx) {
  const [, seriesId, seasonNumber, episodeNumber] = ctx.match;
  const series = await Series.findById(seriesId).select("-accessedBy").lean();
  if (!series) {
    return ctx.answerCbQuery("Series not found.");
  }
  const season = series.series.find((item) => item.seasonNumber === seasonNumber);
  if (!season) {
    return ctx.answerCbQuery("Season not found.");
  }
  const episode = season.episodes.find((item) => item.episodeNumber === episodeNumber);
  if (!episode) {
    return ctx.answerCbQuery("Episode not found.");
  }

  await ctx.answerCbQuery(`Season ${seasonNumber}, Episode ${episodeNumber}`);

  const user = await User.findOne({ telegramId: String(ctx.from.id) })
    .select("savedMovies likedMovies rejectedMovies")
    .lean();
  const isInWatchlist = user?.savedMovies?.includes(String(series._id));
  const actions = await generateInteractiveKeyboard(
    ctx,
    series,
    isInWatchlist,
    checkIsAdmin(ctx),
    reactionOf(user, series._id)
  );
  await showVideo(
    ctx,
    episode.fileId,
    `<b>${escapeHtml(series.name.toUpperCase())}</b>\n\nSeason ${seasonNumber}, Episode ${episodeNumber}\n\n<i>${escapeHtml(series.caption || "")}</i>`,
    [...generateSeriesKeyboard(series, seasonNumber, episodeNumber), ...actions]
  );
}

export default function registerPlayback(bot) {
  bot.action(/^mlink_([a-f0-9]{24})$/, openLinkedMovie);
  bot.action(/^ser_([a-f0-9]{24})_([^_]+)_([^_]+)$/, openEpisode);
}
