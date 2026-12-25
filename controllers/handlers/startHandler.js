import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import User from "#model/User.js";
import AccessLog from "#model/AccessLog.js";
import { checkUserMembership, startMessage } from "#controllers/start.js";
import { startOnboarding } from "#controllers/handlers/onboardingHandler.js";
import { notifyAdminContentAccessed } from "#utilities/admin_notifier.js";
import { generateInteractiveKeyboard, extractGenres } from "#utilities/utilities.js";
import { sendHardGate, sendSoftJoin } from "#utilities/messages/membershipMessage.js";
import { getWeeklyTrendingItems } from "#utilities/trending.js";
import { recordMovieAccess } from "#utilities/movieAccess.js";
import { allowContent } from "#utilities/dailyLimit.js";
import { parseReferrer, confirmReferral } from "#utilities/referral.js";
import { sendUnlockReaction } from "#utilities/aiReaction.js";
import { isUnverified, rememberStartPayload, sendCaptcha } from "#utilities/captcha.js";

function buildCaption(name, baseCaption, botUsername, similarItems, trendingItems) {
  let newCaption = `🎬 <b>${name.toUpperCase()}</b>\n\n`;

  if (similarItems.length > 0) {
    newCaption += `<b>🔗 Similar Picks:</b>\n`;
    similarItems.forEach((item, idx) => {
      newCaption += `${idx + 1}. <a href="https://t.me/${botUsername}?start=${item._id}">${item.name}</a>\n`;
    });
    newCaption += `\n`;
  }

  if (trendingItems.length > 0) {
    newCaption += `<b>🔥 This Week's Picks:</b>\n`;
    trendingItems.forEach((item, idx) => {
      newCaption += `${idx + 1}. <a href="https://t.me/${botUsername}?start=${item.data._id}">${item.data.name}</a>\n`;
    });
    newCaption += `\n`;
  }

  newCaption += `<i>${baseCaption || ""}</i>`;
  return newCaption;
}

async function sendMovieDeepLink(ctx, movie, user, isMember, hasAccessedBefore, isAdmin) {
  const shouldProtect = !isMember && !hasAccessedBefore;
  const isInWatchlist = user.savedMovies?.includes(movie._id.toString());
  const isFirstAccess = await recordMovieAccess({
    content: movie,
    user,
    from: ctx.message.from,
    ctx,
    contentType: "Movie",
  });

  const keyboard = await generateInteractiveKeyboard(ctx, movie, isInWatchlist, isAdmin);

  const botUsername = ctx.botInfo.username;
  const targetTags = extractGenres(movie.keywords);
  let similarMovies = [];

  if (targetTags.length > 0) {
    const regexQueries = targetTags.map(tag => ({
      keywords: { $regex: '#' + tag, $options: 'i' }
    }));
    const candidates = await Movie.find({
      _id: { $ne: movie._id },
      $or: regexQueries
    }).select('_id name keywords views').lean();

    const moviesWithOverlap = candidates.map(otherMovie => {
      const otherMovieTags = extractGenres(otherMovie.keywords);
      const intersection = targetTags.filter(tag => otherMovieTags.includes(tag));
      return {
        _id: otherMovie._id,
        name: otherMovie.name,
        views: otherMovie.views || 0,
        intersectionSize: intersection.length
      };
    });

    similarMovies = moviesWithOverlap
      .filter(m => m.intersectionSize > 0)
      .sort((a, b) => b.intersectionSize - a.intersectionSize || b.views - a.views)
      .slice(0, 3);
  }

  if (similarMovies.length < 3) {
    const extraMovies = await Movie.aggregate([
      { $match: { _id: { $ne: movie._id, $nin: similarMovies.map(m => m._id) } } },
      { $sample: { size: 3 - similarMovies.length } },
      { $project: { _id: 1, name: 1 } }
    ]);
    similarMovies.push(...extraMovies);
  }

  similarMovies = similarMovies.slice(0, 3);
  const excludeIds = [movie._id, ...similarMovies.map(m => m._id)];
  const trendingMovies = await getWeeklyTrendingItems({
    limit: 3,
    excludeIds,
    days: 7,
  });

  const newCaption = buildCaption(movie.name, movie.caption, botUsername, similarMovies, trendingMovies);

  const sent = await ctx.replyWithVideo(movie.movieUrl, {
    caption: newCaption,
    parse_mode: "HTML",
    protect_content: shouldProtect,
    reply_markup: { inline_keyboard: keyboard },
  });

  if (isFirstAccess) {
    sendUnlockReaction(ctx, movie, user, sent.message_id);
  }

  if (!isMember && isFirstAccess) {
    user.accessCount++;
    await user.save();
    if (user.accessCount === 1) {
      return sendSoftJoin(ctx);
    }
  }
}

async function sendSeriesDeepLink(ctx, series, user, isMember, hasAccessedBefore, isAdmin) {
  const userIdStr = ctx.message.from.id.toString();
  const isInWatchlist = user.savedMovies?.includes(series._id.toString());
  const isFirstAccess = !hasAccessedBefore;

  if (isFirstAccess) {
    series.accessedBy = series.accessedBy || [];
    series.accessedBy.push(userIdStr);
    series.views += 1;
    await series.save();
    await AccessLog.create({ contentType: "Series", userId: userIdStr, contentId: series._id });
    // Admin xabari foydalanuvchini kuttirmasin (xatoni o'zi ushlaydi)
    notifyAdminContentAccessed(ctx, ctx.message.from, series, "Series");
  }

  const sortedSeasons = series.series.sort((a, b) => parseInt(a.seasonNumber) - parseInt(b.seasonNumber));
  const firstSeason = sortedSeasons[0];
  if (!firstSeason || !firstSeason.episodes.length) {
    return ctx.reply("No episodes found for this series.");
  }

  const sortedEpisodes = firstSeason.episodes.sort((a, b) => parseInt(a.episodeNumber) - parseInt(b.episodeNumber));
  const firstEpisode = sortedEpisodes[0];

  const { generateSeriesKeyboard } = await import("#utilities/seriesNav.js");
  const keyboard = generateSeriesKeyboard(series, firstSeason.seasonNumber, firstEpisode.episodeNumber);

  const interactiveKeyboard = await generateInteractiveKeyboard(ctx, series, isInWatchlist, isAdmin);
  const fullKeyboard = [...keyboard, ...interactiveKeyboard];

  const targetTags = extractGenres(series.keywords);
  let similarItems = [];
  if (targetTags.length > 0) {
    const regexQueries = targetTags.map(tag => ({
      keywords: { $regex: '#' + tag, $options: 'i' }
    }));
    const movieMatches = await Movie.find({
      _id: { $ne: series._id },
      $or: regexQueries,
    }).select('_id name').sort({ views: -1 }).limit(3).lean();
    similarItems = movieMatches.slice(0, 3).map((m) => ({ _id: m._id, name: m.name }));
  }

  const excludeIds = [series._id, ...similarItems.map((m) => m._id)];
  const trendingItems = await getWeeklyTrendingItems({ limit: 3, excludeIds, days: 7 });
  const captionText = buildCaption(series.name, series.caption, ctx.botInfo.username, similarItems, trendingItems);

  const sent = await ctx.replyWithVideo(firstEpisode.fileId, {
    caption: captionText,
    parse_mode: "HTML",
    protect_content: !isMember,
    reply_markup: { inline_keyboard: fullKeyboard },
  });

  if (isFirstAccess) {
    sendUnlockReaction(ctx, series, user, sent.message_id);
  }

  if (!isMember && isFirstAccess) {
    user.accessCount++;
    await user.save();
    if (user.accessCount === 1) {
      return sendSoftJoin(ctx);
    }
  }
}

export async function handleStart(ctx) {
  if (ctx.session) {
    delete ctx.session.step;
  }

  const userId = ctx.message.from.id;
  const referrerId = parseReferrer(ctx.startPayload);
  const payload = referrerId ? "" : ctx.startPayload;
  const userFirstName = ctx.message.from.first_name;
  const userUsername = ctx.message.from.username || "";
  const limit = parseInt(process.env.LIMIT) || 2;
  const isAdmin =
    ctx.message.from?.username?.toLowerCase() === process.env.ADMIN?.toLowerCase() ||
    userId === parseInt(process.env.ADMIN_ID);

  try {
    const [isMember, foundUser] = await Promise.all([
      checkUserMembership(userId),
      User.findOne({ telegramId: userId }),
    ]);
    let user = foundUser;
    // Qaytib kelgan user yana tavsiya olishi kerak
    if (user && (user.inActive || user.leftTheBot)) {
      user.inActive = false;
      user.leftTheBot = false;
      await user.save();
    }
    if (!user) {
      user = new User({
        telegramId: userId,
        firstName: userFirstName,
        username: userUsername,
        accessCount: 0,
        inActive: false,
        savedMovies: [],
        captchaVerified: isAdmin,
      });
      // Faqat yangi user taklif hisoblanadi; o'zini o'zi taklif qilolmaydi
      if (referrerId && referrerId !== String(userId) && (await User.exists({ telegramId: referrerId }))) {
        user.referredBy = referrerId;
      }
      await user.save();
    }

    // Captchadan o'tmaguncha hech narsa yuborilmaydi va taklif hisoblanmaydi
    if (!isAdmin && isUnverified(user)) {
      rememberStartPayload(ctx, payload);
      return sendCaptcha(ctx);
    }

    if (isMember && user.referredBy && !user.referralConfirmed) {
      await confirmReferral(ctx.telegram, userId);
    }

    if (!isMember && user.accessCount >= limit) {
      return sendHardGate(ctx, limit);
    }

    if (payload) {
      const movie = await Movie.findById(payload);
      if (movie) {
        if (!(await allowContent(ctx, user, movie._id, isAdmin))) {
          return;
        }
        const userIdStr = userId.toString();
        const hasAccessedBefore = movie.accessedBy.includes(userIdStr);
        return sendMovieDeepLink(ctx, movie, user, isMember, hasAccessedBefore, isAdmin);
      }

      const series = await Series.findById(payload);
      if (series) {
        if (!(await allowContent(ctx, user, series._id, isAdmin))) {
          return;
        }
        const userIdStr = userId.toString();
        const hasAccessedBefore = series.accessedBy?.includes(userIdStr);
        return sendSeriesDeepLink(ctx, series, user, isMember, hasAccessedBefore, isAdmin);
      }

      return ctx.reply(
        "<b>⚠️ CONTENT NOT FOUND</b>\n\nSorry, the movie or series you are looking for doesn't exist or has been removed.\n\nTry searching for something else or explore our full library! 🍿",
        {
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [
              [{ text: "🔍 Search Again", switch_inline_query_current_chat: "" }],
              [{ text: "📜 Browse Movie List", callback_data: "page_1" }],
            ],
          },
        }
      );
    }

    if (!user.onboardingCompleted) {
      return startOnboarding(ctx, user);
    }

    return await startMessage(ctx);
  } catch (error) {
    console.error("❌ Error in handleStart:", error);
    return ctx.reply("⚠️ Something went wrong. Please try again later.");
  }
}
