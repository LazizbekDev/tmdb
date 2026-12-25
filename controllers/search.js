import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import User from "#model/User.js";
import { genresQuery, textQuery, titlesQuery } from "#utilities/catalogSearch.js";
import { getAiSuggestions } from "#utilities/aiSearch.js";
import {
  isAdminFrom,
  parseUserSearchQuery,
  searchUsersForAdmin,
  formatUserCard,
  userActionKeyboard,
} from "#utilities/adminUserSearch.js";
import { escapeHtml, truncateBytes } from "#utilities/text.js";

// Telegram inline javobida 50 tadan ortiq natija qabul qilmaydi
const MAX_RESULTS = 50;
const GENRE_RESULTS = 10;
const REQUEST_PREFIX = "request_";
const MAX_CALLBACK_BYTES = 64;
const FIELDS = "name caption teaser";

async function answerAdminUserSearch(ctx, term) {
  const users = await searchUsersForAdmin(term, 10);

  if (users.length === 0) {
    return ctx.answerInlineQuery(
      [
        {
          type: "article",
          id: "no_users",
          title: "No users found",
          description: term ? `Nothing for “${term}”` : "No users in database",
          input_message_content: {
            message_text: term
              ? `No users matching <b>${escapeHtml(term)}</b>.`
              : "No users found.",
            parse_mode: "HTML",
          },
        },
      ],
      { cache_time: 1, is_personal: true }
    );
  }

  const results = users.map((user) => {
    const name = user.firstName || "User";
    const uname = user.username ? `@${user.username}` : user.telegramId;
    const flags = [];
    if (user.isBlocked) {
      flags.push("BLOCKED");
    }
    if (user.leftTheBot) {
      flags.push("left");
    }
    const desc = flags.length ? flags.join(" · ") : "Tap to manage";

    return {
      type: "article",
      id: `user_${user.telegramId}`,
      title: `${user.isBlocked ? "🚫 " : "👤 "}${name}`,
      description: `${uname} · id ${user.telegramId} · ${desc}`,
      input_message_content: {
        message_text: formatUserCard(user),
        parse_mode: "HTML",
      },
      reply_markup: userActionKeyboard(user),
    };
  });

  return ctx.answerInlineQuery(results, { cache_time: 1, is_personal: true });
}

async function isBlockedUser(from) {
  return User.exists({ telegramId: String(from.id), isBlocked: true });
}

const blockedResult = {
  type: "article",
  id: "blocked",
  title: "Access restricted",
  description: "You cannot use this bot",
  input_message_content: { message_text: "Access to this bot has been restricted." },
};

async function findInCatalog(query, limit = MAX_RESULTS) {
  if (!query) {
    return [];
  }
  const [movies, series] = await Promise.all([
    Movie.find(query).select(FIELDS).limit(limit).lean(),
    Series.find(query).select(FIELDS).limit(limit).lean(),
  ]);
  return [
    ...movies.map((item) => toVideoResult(item, "movie", "🎞 Movie")),
    ...series.map((item) => toVideoResult(item, "series", "📺 Series")),
  ].slice(0, MAX_RESULTS);
}

function toVideoResult(item, type, label) {
  return {
    type: "video",
    id: `${type}_${item._id}`,
    title: `${label}: ${item.name}`,
    description: item.caption,
    video_file_id: item.teaser,
    mime_type: "video/mp4",
    caption: `\n<b>${escapeHtml(item.name)}</b>\n\n<i>${escapeHtml(item.caption)}</i>\n`,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [{ text: "Watch Now", url: `https://t.me/${process.env.BOT_USERNAME}?start=${item._id}` }],
        [{ text: "Search", switch_inline_query_current_chat: "" }],
      ],
    },
  };
}

// Tugmaga sig'magan nom qisqaradi: adminga kinoni tanish uchun boshi yetarli
const requestCallback = (query) =>
  REQUEST_PREFIX + truncateBytes(query, MAX_CALLBACK_BYTES - Buffer.byteLength(REQUEST_PREFIX));

const toRequestResult = (query) => ({
  type: "article",
  id: "request", // bunday natija doim bitta, id ham 64 baytdan oshmasligi kerak
  title: `Request: ${query}`,
  input_message_content: {
    message_text: `🎥 <b>${escapeHtml(query)}</b> not found.\nYou can request this movie or series!`,
    parse_mode: "HTML",
  },
  description: `Click to request: ${query}`,
  reply_markup: {
    inline_keyboard: [[{ text: "Send Request", callback_data: requestCallback(query) }]],
  },
});

// Avval AI taklif qilgan nomlar, topilmasa janrlar bo'yicha
async function findWithAi(query) {
  const suggestions = await getAiSuggestions(query);
  if (!suggestions) {
    return [];
  }
  const byTitle = await findInCatalog(titlesQuery(suggestions.titles));
  return byTitle.length ? byTitle : findInCatalog(genresQuery(suggestions.genres), GENRE_RESULTS);
}

export default async function search(ctx) {
  const { query } = ctx.inlineQuery;

  if (isAdminFrom(ctx.from)) {
    const userTerm = parseUserSearchQuery(query);
    if (userTerm !== null) {
      return answerAdminUserSearch(ctx, userTerm);
    }
  } else if (await isBlockedUser(ctx.from)) {
    return ctx.answerInlineQuery([blockedResult], { cache_time: 1, is_personal: true });
  }

  if (!query) {
    return;
  }

  let results = await findInCatalog(textQuery(query));
  if (results.length === 0) {
    results = await findWithAi(query);
  }
  await ctx.answerInlineQuery(results.length ? results : [toRequestResult(query)]);
}
