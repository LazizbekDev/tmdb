import NodeCache from "node-cache";
import { Telegram } from "telegraf";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import { publicUrl } from "#utilities/publicUrl.js";

// getFile natijasi Telegramda kamida 1 soat yaroqli
const pathCache = new NodeCache({ stdTTL: 50 * 60 });

export async function getTeaserPath(fileId) {
  let filePath = pathCache.get(fileId);
  if (filePath === undefined) {
    filePath = (await new Telegram(process.env.BOT_TOKEN).getFile(fileId)).file_path;
    pathCache.set(fileId, filePath);
  }
  return filePath;
}

// Telegram fayl havolasida BOT_TOKEN bor, shuning uchun tashqariga faqat o'z serverimiz havolasi beriladi
export function teaserUrl(fileId) {
  return publicUrl(`/api/teaser/${encodeURIComponent(fileId)}`);
}

// Ochiq endpoint orqali to'liq kino yoki begona fayl olinmasin
export async function isTeaser(fileId) {
  return Boolean((await Movie.exists({ teaser: fileId })) || (await Series.exists({ teaser: fileId })));
}
