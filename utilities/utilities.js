import formatList, { generatePaginationButtons } from "#controllers/list/formatList.js";
import MovieModel from "#model/MovieModel.js";
import SeriesModel from "#model/SeriesModel.js";
import { getPaginatedData } from "#utilities/pagination.js";
import { getLinkedNeighbors } from "#utilities/movieLinks.js";
import { isAdminFrom } from "#utilities/adminUserSearch.js";
import { getTeaserPath, teaserUrl } from "#utilities/teaserFile.js";

// Hashtaglardan toza genre'larni chiqarish
export function extractGenres(keywords) {
  const tags = [];

  for (const kw of keywords || []) {
    const matches = kw.match(/#[^\s#]+/g);
    if (matches) {
      for (const tag of matches) {
        const clean = tag.replace("#", "").trim();
        if (clean && !tags.includes(clean)) {
          tags.push(clean);
        }
      }
    }
  }
  return tags;
}

// Random content oluvchi helper
export async function getRandomContent(excludeIds = []) {
  const movie = await MovieModel.aggregate([
    { $match: { _id: { $nin: excludeIds } } },
    { $sample: { size: 1 } },
  ]);

  if (movie.length) {return { type: "movie", data: movie[0] };}

  const series = await SeriesModel.aggregate([
    { $match: { _id: { $nin: excludeIds } } },
    { $sample: { size: 1 } },
  ]);

  if (series.length) {return { type: "series", data: series[0] };}

  return null;
}

// Matnni tozalash funksiyasi
export const cleanText = (text) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Diakritik belgilarni olib tashlash
    .replace(/[^\w\s]|_/g, "") // Barcha maxsus belgilarni olib tashlash, faqat harf va raqamlarni saqlash
    .replace(/\s+/g, "") // Bir nechta bo'shliqlarni olib tashlash
    .toLowerCase(); // Kichik harflarga o'tkazish

// AI janrlarini bazadagi (bo'shliqsiz, tozalangan) kalit so'zlarga moslaydi
const GENRE_ALIASES = { sciencefiction: "scifi", scifi: "sciencefiction" };

export const buildGenreRegex = (genres = []) => {
  const terms = genres
    .map((genre) => cleanText(String(genre)))
    .filter(Boolean)
    .flatMap((term) => (GENRE_ALIASES[term] ? [term, GENRE_ALIASES[term]] : [term]));

  // bo'sh regex hamma narsaga mos kelib qoladi, shuning uchun null
  return terms.length ? new RegExp([...new Set(terms)].join("|"), "i") : null;
};

export const getExtension = (mimeType = "") => {
  const map = {
    "video/mp4": "mp4",
    "video/x-matroska": "mkv",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "audio/mpeg": "mp3",
    "audio/ogg": "ogg",
  };
  return map[mimeType.toLowerCase()] || "mp4"; // default
};

const PAGE_SIZE = 10;

// Foydalanuvchi turgan sahifasini qayta bossa Telegram shu xatoni beradi: bu oddiy holat
const isNotModified = (error) =>
  error?.response?.error_code === 400 && error.response.description?.includes("message is not modified");

async function sendPage(ctx, text, keyboard, reply) {
  const options = { parse_mode: "HTML", reply_markup: { inline_keyboard: keyboard } };
  if (!ctx.callbackQuery) {
    await reply(text, options);
    return;
  }
  try {
    await ctx.editMessageText(text, options);
  } catch (error) {
    if (!isNotModified(error)) {
      throw error;
    }
  }
  await ctx.answerCbQuery();
}

// reply: yangi xabar o'rniga boshqacha javob berish uchun (masalan "qidiryapman" xabarini almashtirish)
export const handlePagination = async (
  ctx,
  page,
  {
    query = {},
    prefix = "search_list_",
    header = null,
    sort = "new",
    reply = (text, options) => ctx.reply(text, options),
  } = {}
) => {
  const [movies, series] = await Promise.all([
    getPaginatedData(MovieModel, page, PAGE_SIZE, query, sort),
    getPaginatedData(SeriesModel, page, PAGE_SIZE, query, sort),
  ]);

  if (movies.data.length === 0 && series.data.length === 0) {
    const text = "😔 No results appeared!";
    await (ctx.callbackQuery ? ctx.answerCbQuery(text) : reply(text));
    return;
  }

  const headerText = header && page === 1 ? header(movies.totalCount, series.totalCount) : "";
  const totalPages = Math.max(movies.totalPages, series.totalPages);
  await sendPage(
    ctx,
    headerText + formatList(movies.data, series.data, page, PAGE_SIZE),
    generatePaginationButtons(page, totalPages, prefix, sort),
    reply
  );
};

export const sendJoinWarning = async (ctx) => {
  const { sendSoftJoin } = await import("#utilities/messages/membershipMessage.js");
  return sendSoftJoin(ctx);
};

// Userning shu kontentga oldingi bahosi: tugmada ✓ bilan ko'rsatiladi
export const reactionOf = (user, contentId) => {
  const id = String(contentId);
  if (user?.likedMovies?.includes(id)) {
    return "liked";
  }
  return user?.rejectedMovies?.includes(id) ? "not_me" : null;
};

export const generateInteractiveKeyboard = async (ctx, item, isInWatchlist, isAdmin, selectedReaction = null) => {
  const keyboard = [];

  if (item.prevMovie || item.nextMovie) {
    const { prev, next } = await getLinkedNeighbors(item);
    const navRow = [];
    const shortLabel = (name, fallback) => {
      const text = name || fallback;
      return text.length > 20 ? `${text.slice(0, 19)}…` : text;
    };
    if (prev) {
      navRow.push({
        text: `⬅️ ${shortLabel(prev.name, "Oldingi")}`,
        callback_data: `mlink_${prev._id}`,
      });
    }
    if (next) {
      navRow.push({
        text: `${shortLabel(next.name, "Keyingi")} ➡️`,
        callback_data: `mlink_${next._id}`,
      });
    }
    if (navRow.length) {
      keyboard.push(navRow);
    }
  }

  const likedLabel = selectedReaction === "liked" ? "👍 Liked ✓" : "👍 Liked";
  const notMeLabel = selectedReaction === "not_me" ? "👎 Not for me ✓" : "👎 Not for me";

  keyboard.push([
    { text: likedLabel, callback_data: `reaction_liked_${item._id}` },
    { text: notMeLabel, callback_data: `reaction_not_me_${item._id}` },
  ]);

  if (isAdmin) {
    keyboard.push([
      { text: "Delete 🗑", callback_data: `delete_${item._id}` },
      { text: "Update ✏️", callback_data: `update_${item._id}` },
    ]);
    if (item.movieUrl) {
      keyboard.push([
        { text: "🔗 Link sequel", callback_data: `link_ask_${item._id}` },
      ]);
    }
  }

  // Watchlist toggle
  keyboard.push([
    {
      text: isInWatchlist ? "💔 Remove" : "❤️ Add to Watchlist",
      callback_data: isInWatchlist ? `remove_later_${item._id}` : `save_later_${item._id}`,
    },
  ]);


  // Search
  keyboard.push([{ text: "Search", switch_inline_query_current_chat: "" }]);

  // Share to Story
  let videoUrl = "";
  try {
    if (item.teaser) {
      // 20 MB dan katta faylni Telegram bermaydi: bunda tugma ko'rsatilmaydi
      await getTeaserPath(item.teaser);
      videoUrl = teaserUrl(item.teaser);
    }
  } catch (error) {
    console.error("Failed to generate file URL for story sharing:", error);
  }

  if (videoUrl) {
    const MINI_APP_URL = "https://tmdb-miniapp.vercel.app";
    const encodedVideo = encodeURIComponent(videoUrl);
    const encodedName = encodeURIComponent(item.name || "Kino");

    keyboard.push([
      {
        text: "🎥 Watch Teaser",
        web_app: {
          url: `${MINI_APP_URL}?video=${encodedVideo}&name=${encodedName}&movie_id=${item._id}&bot_username=${process.env.BOT_USERNAME || 'kasimkhujaevabot'}`
        }
      },
    ]);
  }

  return keyboard;
};

export const checkIsAdmin = (ctx) => isAdminFrom(ctx.from);

export const findContentById = async (id) => (await MovieModel.findById(id)) || SeriesModel.findById(id);

export const getWatchlistToggleButton = (movieId, isAdded) => {
  return {
    inline_keyboard: [
      [
        {
          text: isAdded ? "💔 Remove" : "❤️ Add to Watchlist",
          callback_data: isAdded ? `remove_later_${movieId}` : `save_later_${movieId}`,
        },
      ],
      [
        {
          text: "🔍 Search",
          switch_inline_query_current_chat: "",
        },
      ],
    ],
  };
};
