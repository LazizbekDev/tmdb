import User from "#model/User.js";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import AccessLog from "#model/AccessLog.js";
import { cleanText, extractGenres } from "#utilities/utilities.js";
import { ONBOARDING_GENRES } from "#utilities/messages/onboardingMessage.js";
import { change, getPeriod, notAdmin } from "#utilities/stats/period.js";

// Heshteglar orasida aktyor ismlari ham bor, shuning uchun faqat ma'lum janrlar olinadi
const GENRES = new Map([
  ...[
    ...ONBOARDING_GENRES, "Adventure", "Animation", "Anime", "Biography", "Crime", "Documentary", "Family",
    "Fantasy", "History", "Musical", "Mystery", "Sport", "War", "Western",
  ].map((genre) => [cleanText(genre), genre]),
  ["sciencefiction", "Sci-Fi"],
]);
const LIST_SIZE = 10;
const REACTION_LIST_SIZE = 5;
// Bitta odamning bahosi umumiy fikr emas
const MIN_REACTIONS = 2;
// Bir-ikki kontentli janrning o'rtachasi tasodifiy bo'ladi
const MIN_GENRE_TITLES = 3;

const genresOf = (keywords) => [
  ...new Set(extractGenres(keywords).map((tag) => GENRES.get(cleanText(tag))).filter(Boolean)),
];

const opensByTitle = async (from, to) => {
  const rows = await AccessLog.aggregate([
    { $match: { createdAt: { $gte: from, $lte: to }, userId: notAdmin() } },
    { $group: { _id: "$contentId", opens: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.opens]));
};

const countInUsers = async (field) => {
  const rows = await User.aggregate([
    { $match: { [`${field}.0`]: { $exists: true }, telegramId: notAdmin() } },
    { $unwind: `$${field}` },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
};

const loadCatalog = async () => {
  const fields = "name keywords views teaser channelPublishAt channelPostedAt";
  const [movies, series] = await Promise.all([Movie.find().select(fields).lean(), Series.find().select(fields).lean()]);
  return [...movies.map((doc) => ({ ...doc, type: "movie" })), ...series.map((doc) => ({ ...doc, type: "series" }))];
};

const mostReacted = (titles, field) =>
  titles
    .filter((title) => title[field] >= MIN_REACTIONS)
    .sort((a, b) => b[field] - a[field])
    .slice(0, REACTION_LIST_SIZE);

export async function buildContentReport(days) {
  const period = getPeriod(days);
  const [catalog, opens, previousOpens, saves, likes, rejects] = await Promise.all([
    loadCatalog(),
    opensByTitle(period.start, period.end),
    opensByTitle(period.prevStart, period.prevEnd),
    countInUsers("savedMovies"),
    countInUsers("likedMovies"),
    countInUsers("rejectedMovies"),
  ]);

  const titles = catalog.map((doc) => {
    const id = String(doc._id);
    return {
      id,
      name: doc.name,
      type: doc.type,
      addedAt: doc._id.getTimestamp(),
      opens: opens.get(id) || 0,
      change: change(opens.get(id) || 0, previousOpens.get(id) || 0),
      saves: saves.get(id) || 0,
      likes: likes.get(id) || 0,
      rejects: rejects.get(id) || 0,
      views: doc.views || 0,
      hasTeaser: Boolean(doc.teaser),
      publishAt: doc.channelPublishAt || null,
      postedAt: doc.channelPostedAt || null,
      genres: genresOf(doc.keywords),
    };
  });

  const genres = new Map();
  for (const title of titles) {
    for (const genre of title.genres) {
      const row = genres.get(genre) || { genre, titles: 0, opens: 0 };
      row.titles += 1;
      row.opens += title.opens;
      genres.set(genre, row);
    }
  }

  const present = (title) => ({ ...title, genres: undefined });
  const queue = titles.filter((title) => title.publishAt && !title.postedAt);
  const noTeaser = titles.filter((title) => !title.hasTeaser);
  const asleep = titles.filter((title) => !title.opens && title.addedAt < period.start);

  return {
    days,
    total: titles.length,
    top: titles.filter((title) => title.opens).sort((a, b) => b.opens - a.opens).slice(0, LIST_SIZE).map(present),
    asleep: {
      count: asleep.length,
      items: asleep.sort((a, b) => b.views - a.views).slice(0, LIST_SIZE).map(present),
    },
    liked: mostReacted(titles, "likes").map(present),
    rejected: mostReacted(titles, "rejects").map(present),
    queue: queue.sort((a, b) => a.publishAt - b.publishAt).map(present),
    noTeaser: noTeaser.sort((a, b) => b.opens - a.opens || b.views - a.views).slice(0, LIST_SIZE).map(present),
    noTeaserCount: noTeaser.length,
    genres: [...genres.values()]
      .filter((row) => row.titles >= MIN_GENRE_TITLES)
      .map((row) => ({ ...row, perTitle: Math.round((row.opens / row.titles) * 10) / 10 }))
      .sort((a, b) => b.perTitle - a.perTitle),
  };
}

export async function searchCatalog(query, limit = 8) {
  const cleaned = cleanText(String(query || ""));
  if (!cleaned) {
    return [];
  }
  const filter = { cleanedName: { $regex: cleaned } };
  const [movies, series] = await Promise.all([
    Movie.find(filter).select("name").limit(limit).lean(),
    Series.find(filter).select("name").limit(limit).lean(),
  ]);
  return [
    ...movies.map(({ _id, name }) => ({ id: _id, name, type: "movie" })),
    ...series.map(({ _id, name }) => ({ id: _id, name, type: "series" })),
  ].slice(0, limit);
}
