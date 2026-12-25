import { buildGenreRegex, cleanText } from "#utilities/utilities.js";

export const textQuery = (cleanedText) => ({
  $or: [
    { cleanedName: { $regex: cleanedText, $options: "i" } },
    { cleanedKeywords: { $regex: cleanedText, $options: "i" } },
  ],
});

// Bo'sh ro'yxatda null: bo'sh $or MongoDB'da xato beradi
export const titlesQuery = (titles) =>
  titles.length
    ? { $or: titles.map((title) => ({ cleanedName: { $regex: cleanText(title), $options: "i" } })) }
    : null;

export function genresQuery(genres) {
  const regex = buildGenreRegex(genres);
  return regex && { cleanedKeywords: { $regex: regex } };
}
