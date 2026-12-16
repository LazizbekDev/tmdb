import AccessLog from "#model/AccessLog.js";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import NodeCache from "node-cache";

const cache = new NodeCache({ stdTTL: 300, useClones: false });

export const getTrendingContent = async (limit = 5, days = 7) => {
  const cacheKey = `${limit}:${days}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const trending = await AccessLog.aggregate([
    { $match: { createdAt: { $gte: since } } },
    { $group: { _id: "$contentId", count: { $sum: 1 }, type: { $first: "$contentType" } } },
    { $sort: { count: -1 } },
    { $limit: limit }
  ]);

  const found = await Promise.all(
    trending.map((item) => {
      const Model = item.type === "Movie" ? Movie : Series;
      return Model.findById(item._id).select("name").lean();
    })
  );

  const results = trending.flatMap((item, i) =>
    found[i] ? [{ type: item.type.toLowerCase(), data: found[i], count: item.count }] : []
  );

  cache.set(cacheKey, results);
  return results;
};

export const getWeeklyTrendingItems = async ({ limit = 3, excludeIds = [], days = 7 } = {}) => {
  const trending = await getTrendingContent(limit, days);
  const excluded = new Set(excludeIds.map((id) => id.toString()));

  return trending.filter((item) => !excluded.has(item.data?._id?.toString()));
};
