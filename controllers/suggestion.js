import MovieModel from "#model/MovieModel.js";
import SeriesModel from "#model/SeriesModel.js";
import User from "#model/User.js";
import { adminNotifier } from "#utilities/admin_notifier.js";
import { extractGenres } from "#utilities/utilities.js";
import { isGoneError, removeBlockedUser } from "#utilities/blockedUsers.js";
import { escapeHtml, escapeRegex } from "#utilities/text.js";

const shorten = (text = "", max = 700) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

// Avval user janrlaridan, topilmasa eng ko'p ko'rilganlardan (faqat teaser'li)
async function findSuggestion(excludeIds, genres) {
  const base = { _id: { $nin: excludeIds }, teaser: { $exists: true, $ne: "" } };
  const filters = [base];
  if (genres.length) {
    const genreRegex = new RegExp(`#(${genres.map(escapeRegex).join("|")})`, "i");
    filters.unshift({ ...base, keywords: { $elemMatch: { $regex: genreRegex } } });
  }

  for (const filter of filters) {
    for (const [type, Model] of [["movie", MovieModel], ["series", SeriesModel]]) {
      const data = await Model.findOne(filter).sort({ views: -1 }).select("name caption keywords teaser").lean();
      if (data) {
        return { type, data };
      }
    }
  }
  return null;
}

export const suggestMovie = async (bot, userId, isRetry = false) => {
  try {
    // Foydalanuvchini topish
    const user = await User.findOne({ telegramId: userId });
    if (!user) {
      console.log(`🚫 Foydalanuvchi ${userId} topilmadi`);
      return;
    }

    // Admin bloklagan userga tavsiya yuborilmaydi
    if (user.isBlocked || user.captchaVerified !== true) {
      return;
    }

    const accessedIds = user.accessedMovies || [];
    const suggestedIds = user.suggestedMovies || [];
    const savedIds = user.savedMovies || [];
    const rejectedIds = user.rejectedMovies || [];
    const likedIds = user.likedMovies || [];

    // Barcha qiziqarli ID'larni yig'ish (accessed + saved + liked)
    const allInterestIds = [...new Set([...accessedIds, ...savedIds, ...likedIds])];

    // Faqat keywords maydonini olish uchun optimallashtirilgan so'rov
    const interestMovies = await MovieModel.find(
      { _id: { $in: allInterestIds } },
      { keywords: 1 }
    ).lean();

    const interestSeries = await SeriesModel.find(
      { _id: { $in: allInterestIds } },
      { keywords: 1 }
    ).lean();

    // Janrlar bo'yicha vaznli hisoblash
    const keywordCount = {};

    // Explicit favorite genres get highest weight
    (user.favoriteGenres || []).forEach((genre) => {
      keywordCount[genre] = (keywordCount[genre] || 0) + 3;
    });

    [...interestMovies, ...interestSeries].forEach(item => {
      const genres = extractGenres(item.keywords);
      // Yoqqani aniq aytilgan kontent shunchaki ochilganidan muhimroq
      const weight = likedIds.includes(String(item._id)) ? 2 : 1;
      genres.forEach(genre => {
        keywordCount[genre] = (keywordCount[genre] || 0) + weight;
      });
    });

    const sortedGenres = Object.entries(keywordCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5) // Eng muhim 5 ta janrni olish (ko'proq variant uchun)
      .map(([genre]) => genre);

    // Yangi kontent tugasa, avval tavsiya qilinganlar, keyin ko'rilganlar qayta aylanadi.
    // "Not for me" deb belgilanganlar hech qachon qaytmaydi.
    const excludeTiers = [
      [...suggestedIds, ...accessedIds, ...rejectedIds],
      [...accessedIds, ...rejectedIds],
      rejectedIds,
    ];

    let content = null;
    let tier = 0;
    for (; tier < excludeTiers.length && !content; tier++) {
      content = await findSuggestion(excludeTiers[tier], sortedGenres);
    }

    // Katalogda teaser'li mos kontent umuman yo'q
    if (!content) {
      return;
    }
    const recycled = tier > 1;

    const item = content.data;
    const genres = extractGenres(item.keywords)
      .slice(0, 5)
      .map((g) => `#${g}`)
      .join(" ");

    const label = content.type === "series" ? "🎬 <b>Suggested Series</b>" : "🎥 <b>Suggested Movie</b>";
    const extraInfo = item.year ? ` (${item.year})` : "";
    const ratingInfo = item.rating ? ` ⭐ ${item.rating}/10` : "";

    const caption = `
${label}
🎬 <b>${escapeHtml(item.name)}${extraInfo}</b>
${ratingInfo}

${escapeHtml(shorten(item.caption))}

🎭 <b>Genres:</b> ${escapeHtml(genres)}

──────────────────
🍿 <i>Tap the button below to watch the full movie/series instantly!</i>`;

    // Teaserni birinchi bo'lib yuboramiz
    await bot.telegram.sendVideo(
      userId,
      item.teaser,
      {
        caption,
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: "🍿 Watch Now",
                url: `https://t.me/${process.env.BOT_USERNAME}?start=${item._id}`,
              },
            ],
            [
              {
                text: "📌 Add to Watch List",
                callback_data: `save_later_${item._id}`,
              },
            ],
          ],
        },
      }
    );

    // Tavsiya qilingan kontentni saqlash (aylanish boshlansa tarix yangidan)
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          suggestedMovies: recycled ? [String(item._id)] : [...suggestedIds, String(item._id)],
          inActive: false,
          leftTheBot: false,
        },
      }
    );
  } catch (error) {
    if (isGoneError(error)) {
      await removeBlockedUser(userId);
      console.log(`🚫 Foydalanuvchi ${userId} botni bloklagan, bazadan olib tashlandi`);
      return;
    }

    // Telegram flood control: aytilgan vaqtni kutib, bir marta qayta urinamiz
    const retryAfter = error.parameters?.retry_after;
    if (error.code === 429 && retryAfter && !isRetry) {
      await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));
      return suggestMovie(bot, userId, true);
    }

    console.error("Error suggesting movie:", error);
    await adminNotifier(bot, error, null, "suggestMovie");
  }
};
