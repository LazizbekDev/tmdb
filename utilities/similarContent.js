import Movie from "#model/MovieModel.js";
import { escapeRegex } from "#utilities/text.js";
import { extractGenres } from "#utilities/utilities.js";

const MAX_SIMILAR = 3;

const sharesTag = (content, tags) => ({
  _id: { $ne: content._id },
  $or: tags.map((tag) => ({ keywords: { $regex: `#${escapeRegex(tag)}`, $options: "i" } })),
});

async function findByCommonTags(movie) {
  const tags = extractGenres(movie.keywords);
  if (tags.length === 0) {
    return [];
  }
  const candidates = await Movie.find(sharesTag(movie, tags)).select("name keywords views").lean();
  return candidates
    .map(({ _id, name, views, keywords }) => {
      const candidateTags = extractGenres(keywords);
      return { _id, name, views: views || 0, common: tags.filter((tag) => candidateTags.includes(tag)).length };
    })
    // Regex "#Dram" uchun "#Drama" ni ham topadi, to'liq mos teglar shu yerda sanaladi
    .filter(({ common }) => common > 0)
    .sort((a, b) => b.common - a.common || b.views - a.views)
    .slice(0, MAX_SIMILAR);
}

// Umumiy teglari ko'p kinolar, yetmasa tasodifiylari bilan to'ldiriladi
export async function findSimilarToMovie(movie) {
  const similar = await findByCommonTags(movie);
  if (similar.length === MAX_SIMILAR) {
    return similar;
  }
  const random = await Movie.aggregate([
    { $match: { _id: { $nin: [movie._id, ...similar.map(({ _id }) => _id)] } } },
    { $sample: { size: MAX_SIMILAR - similar.length } },
    { $project: { name: 1 } },
  ]);
  return [...similar, ...random];
}

// Umumiy tegi bor eng ko'p ochilgan kinolar, topilmasa bo'sh
export async function findSimilarToSeries(series) {
  const tags = extractGenres(series.keywords);
  if (tags.length === 0) {
    return [];
  }
  return Movie.find(sharesTag(series, tags)).select("name").sort({ views: -1 }).limit(MAX_SIMILAR).lean();
}
