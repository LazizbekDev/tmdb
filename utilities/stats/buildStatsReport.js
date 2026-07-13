import mongoose from "mongoose";
import User from "#model/User.js";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import AccessLog from "#model/AccessLog.js";
import Feedback from "#model/Feedback.js";
import UserSubmission from "#model/FilmRequest.js";
import { getTrendingContent } from "#utilities/trending.js";

const MS_DAY = 24 * 60 * 60 * 1000;

const daysAgo = (days) => new Date(Date.now() - days * MS_DAY);

const objectIdSince = (days) =>
  mongoose.Types.ObjectId.createFromTime(Math.floor(daysAgo(days).getTime() / 1000));

const countSinceObjectId = (Model, days) =>
  Model.countDocuments({ _id: { $gte: objectIdSince(days) } });

const uniqueUsersSince = async (days) => {
  const ids = await AccessLog.distinct("userId", {
    createdAt: { $gte: daysAgo(days) },
  });
  return ids.length;
};

const unlocksSince = (days, contentType) => {
  const filter = { createdAt: { $gte: daysAgo(days) } };
  if (contentType) {
    filter.contentType = contentType;
  }
  return AccessLog.countDocuments(filter);
};

/**
 * Builds a comprehensive, dynamic stats snapshot from live DB data.
 * AccessLog metrics reflect first-time unlocks (not every replay).
 */
export async function buildStatsReport() {
  const [
    totalUsers,
    totalMovies,
    totalSeries,
    newUsers1,
    newUsers7,
    newUsers30,
    newMovies1,
    newMovies7,
    newMovies30,
    newSeries1,
    newSeries7,
    newSeries30,
    unlocks1,
    unlocks7,
    unlocks30,
    movieUnlocks7,
    seriesUnlocks7,
    movieUnlocks30,
    seriesUnlocks30,
    activeUsers1,
    activeUsers7,
    activeUsers30,
    subscribed,
    leftTheBot,
    inactive,
    notificationsOn,
    withWatchlist,
    onboardingDone,
    openFeedback,
    totalFeedback,
    feedback7,
    requests1,
    requests7,
    requests30,
    trending7,
    topMoviesByViews,
  ] = await Promise.all([
    User.countDocuments(),
    Movie.countDocuments(),
    Series.countDocuments(),

    countSinceObjectId(User, 1),
    countSinceObjectId(User, 7),
    countSinceObjectId(User, 30),

    countSinceObjectId(Movie, 1),
    countSinceObjectId(Movie, 7),
    countSinceObjectId(Movie, 30),

    countSinceObjectId(Series, 1),
    countSinceObjectId(Series, 7),
    countSinceObjectId(Series, 30),

    unlocksSince(1),
    unlocksSince(7),
    unlocksSince(30),
    unlocksSince(7, "Movie"),
    unlocksSince(7, "Series"),
    unlocksSince(30, "Movie"),
    unlocksSince(30, "Series"),

    uniqueUsersSince(1),
    uniqueUsersSince(7),
    uniqueUsersSince(30),

    User.countDocuments({ isSubscribed: true }),
    User.countDocuments({ leftTheBot: true }),
    User.countDocuments({ inActive: true }),
    User.countDocuments({ notificationsEnabled: { $ne: false } }),
    User.countDocuments({ savedMovies: { $exists: true, $not: { $size: 0 } } }),
    User.countDocuments({ onboardingCompleted: true }),

    Feedback.countDocuments({ replied: false }),
    Feedback.countDocuments(),
    Feedback.countDocuments({ date: { $gte: daysAgo(7) } }),

    UserSubmission.countDocuments({ timestamp: { $gte: daysAgo(1) } }),
    UserSubmission.countDocuments({ timestamp: { $gte: daysAgo(7) } }),
    UserSubmission.countDocuments({ timestamp: { $gte: daysAgo(30) } }),

    getTrendingContent(5, 7),
    Movie.find().sort({ views: -1 }).limit(3).select("name views").lean(),
  ]);

  const activeBase = Math.max(totalUsers - leftTheBot, 1);
  const pct = (n, base = totalUsers) =>
    base > 0 ? Math.round((n / base) * 1000) / 10 : 0;

  return {
    generatedAt: new Date(),
    totals: {
      users: totalUsers,
      movies: totalMovies,
      series: totalSeries,
      catalog: totalMovies + totalSeries,
    },
    growth: {
      users: { d1: newUsers1, d7: newUsers7, d30: newUsers30 },
      movies: { d1: newMovies1, d7: newMovies7, d30: newMovies30 },
      series: { d1: newSeries1, d7: newSeries7, d30: newSeries30 },
    },
    engagement: {
      unlocks: { d1: unlocks1, d7: unlocks7, d30: unlocks30 },
      activeUsers: { d1: activeUsers1, d7: activeUsers7, d30: activeUsers30 },
      movieUnlocks: { d7: movieUnlocks7, d30: movieUnlocks30 },
      seriesUnlocks: { d7: seriesUnlocks7, d30: seriesUnlocks30 },
      // Share of non-churned users who unlocked something in the last 7 days
      weeklyActiveRate: pct(activeUsers7, activeBase),
      dailyActiveRate: pct(activeUsers1, activeBase),
    },
    audience: {
      subscribed,
      subscribedRate: pct(subscribed),
      leftTheBot,
      leftRate: pct(leftTheBot),
      inactive,
      inactiveRate: pct(inactive),
      notificationsOn,
      notificationsRate: pct(notificationsOn),
      withWatchlist,
      watchlistRate: pct(withWatchlist),
      onboardingDone,
      onboardingRate: pct(onboardingDone),
      reachable: Math.max(totalUsers - leftTheBot - inactive, 0),
    },
    support: {
      openFeedback,
      totalFeedback,
      feedback7,
      requests: { d1: requests1, d7: requests7, d30: requests30 },
    },
    top: {
      trending7: trending7.map((item) => ({
        name: item.data?.name || "Noma'lum",
        type: item.type,
        count: item.count,
      })),
      allTimeMovies: topMoviesByViews.map((m) => ({
        name: m.name,
        views: m.views || 0,
      })),
    },
  };
}
