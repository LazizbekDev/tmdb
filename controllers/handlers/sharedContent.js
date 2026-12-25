import mongoose from "mongoose";
import Movie from "#model/MovieModel.js";
import { sendUnlockReaction } from "#utilities/aiReaction.js";
import { allowContent } from "#utilities/dailyLimit.js";
import { sortEpisodes, sortSeasons } from "#utilities/episodes.js";
import { contentCaption, contentNotFoundKeyboard, contentNotFoundText } from "#utilities/messages/contentMessage.js";
import { countGuestAccess, recordMovieAccess } from "#utilities/movieAccess.js";
import { generateSeriesKeyboard } from "#utilities/seriesNav.js";
import { findSimilarToMovie, findSimilarToSeries } from "#utilities/similarContent.js";
import { getWeeklyTrendingItems } from "#utilities/trending.js";
import { findContentById, generateInteractiveKeyboard, reactionOf } from "#utilities/utilities.js";

// Kino va serial faqat shu yerdagi qiymatlar bilan farq qiladi. Yuboradigan video bo'lmasa null.
const describeMovie = (movie) => ({
  contentType: "Movie",
  video: movie.movieUrl,
  navigation: [],
  findSimilar: findSimilarToMovie,
  alwaysProtected: false,
});

function describeSeries(series) {
  // Epizodlari o'chirilgan bo'sh fasl tashlab o'tiladi
  const season = sortSeasons(series.series).find(({ episodes }) => episodes.length > 0);
  if (!season) {
    return null;
  }
  const episode = sortEpisodes(season.episodes)[0];
  return {
    contentType: "Series",
    video: episode.fileId,
    navigation: generateSeriesKeyboard(series, season.seasonNumber, episode.episodeNumber),
    findSimilar: findSimilarToSeries,
    alwaysProtected: true,
  };
}

async function buildCaption(ctx, content, findSimilar) {
  const similar = await findSimilar(content);
  const trending = await getWeeklyTrendingItems({ excludeIds: [content._id, ...similar.map(({ _id }) => _id)] });
  return contentCaption(content, {
    botUsername: ctx.botInfo.username,
    similar,
    trending: trending.map(({ data }) => data),
  });
}

async function sendContent(ctx, content, details, { user, isMember, isAdmin }) {
  const isFirstAccess = await recordMovieAccess({
    content,
    user,
    from: ctx.from,
    ctx,
    contentType: details.contentType,
  });

  const isInWatchlist = user.savedMovies?.includes(String(content._id));
  const actions = await generateInteractiveKeyboard(ctx, content, isInWatchlist, isAdmin, reactionOf(user, content._id));
  const sent = await ctx.replyWithVideo(details.video, {
    caption: await buildCaption(ctx, content, details.findSimilar),
    parse_mode: "HTML",
    protect_content: !isMember && (isFirstAccess || details.alwaysProtected),
    reply_markup: { inline_keyboard: [...details.navigation, ...actions] },
  });

  if (!isFirstAccess) {
    return;
  }
  // Kutilmaydi: AI javobi sekin, xatoni o'zi ushlaydi
  sendUnlockReaction(ctx, content, user, sent.message_id);
  if (!isMember) {
    await countGuestAccess(ctx, user);
  }
}

// "/start <ID>" havolasi. viewer: { user, isMember, isAdmin }
export async function openSharedContent(ctx, contentId, viewer) {
  // Havolani istalgan odam o'zgartira oladi: noto'g'ri ID xato emas, "topilmadi" hisoblanadi
  const content = mongoose.isValidObjectId(contentId) ? await findContentById(contentId) : null;
  if (!content) {
    return ctx.reply(contentNotFoundText, { parse_mode: "HTML", reply_markup: contentNotFoundKeyboard });
  }
  // Limitdan oldin: video ololmagan userning kunlik limiti va ko'rishlar soni o'zgarmasin
  const details = content instanceof Movie ? describeMovie(content) : describeSeries(content);
  if (!details) {
    return ctx.reply("No episodes found for this series.");
  }
  if (await allowContent(ctx, viewer.user, content._id, viewer.isAdmin)) {
    await sendContent(ctx, content, details, viewer);
  }
}
