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
const describeMovie = (movie, { isMember, isFirstAccess }) => ({
  video: movie.movieUrl,
  navigation: [],
  findSimilar: findSimilarToMovie,
  isProtected: !isMember && isFirstAccess,
});

function describeSeries(series, { isMember }) {
  const season = sortSeasons(series.series)[0];
  const episode = sortEpisodes(season?.episodes)[0];
  return episode
    ? {
        video: episode.fileId,
        navigation: generateSeriesKeyboard(series, season.seasonNumber, episode.episodeNumber),
        findSimilar: findSimilarToSeries,
        isProtected: !isMember,
      }
    : null;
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

async function sendContent(ctx, content, { user, isMember, isAdmin }) {
  const isMovie = content instanceof Movie;
  const isFirstAccess = await recordMovieAccess({
    content,
    user,
    from: ctx.from,
    ctx,
    contentType: isMovie ? "Movie" : "Series",
  });

  const details = (isMovie ? describeMovie : describeSeries)(content, { isMember, isFirstAccess });
  if (!details) {
    return ctx.reply("No episodes found for this series.");
  }

  const isInWatchlist = user.savedMovies?.includes(String(content._id));
  const actions = await generateInteractiveKeyboard(ctx, content, isInWatchlist, isAdmin, reactionOf(user, content._id));
  const sent = await ctx.replyWithVideo(details.video, {
    caption: await buildCaption(ctx, content, details.findSimilar),
    parse_mode: "HTML",
    protect_content: details.isProtected,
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
  if (await allowContent(ctx, viewer.user, content._id, viewer.isAdmin)) {
    await sendContent(ctx, content, viewer);
  }
}
