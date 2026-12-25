import { buildGenreRegex, cleanText } from "#utilities/utilities.js";

const CYRILLIC = /\p{Script=Cyrillic}/u;

// Katalog inglizcha, cleanText esa kirill harflarini o'chiradi: "Дюна 2" dan faqat "2" qolardi.
// null — to'g'ridan-to'g'ri qidirib bo'lmaydi, inglizcha nomni AI topadi.
// Bo'sh regex ham berilmaydi: u butun katalogga mos keladi.
export function textQuery(text) {
  const cleaned = CYRILLIC.test(text) ? "" : cleanText(text);
  return cleaned
    ? {
        $or: [
          { cleanedName: { $regex: cleaned, $options: "i" } },
          { cleanedKeywords: { $regex: cleaned, $options: "i" } },
        ],
      }
    : null;
}

// Nom qolmasa null: bo'sh $or MongoDB'da xato beradi
export function titlesQuery(titles) {
  const names = titles.map((title) => cleanText(String(title))).filter(Boolean);
  return names.length ? { $or: names.map((name) => ({ cleanedName: { $regex: name, $options: "i" } })) } : null;
}

export function genresQuery(genres) {
  const regex = buildGenreRegex(genres);
  return regex && { cleanedKeywords: { $regex: regex } };
}
