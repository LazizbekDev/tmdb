import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import { cleanText, buildGenreRegex } from "#utilities/utilities.js";
import { getAiSuggestions } from "#utilities/aiSearch.js";
import {
  isAdminFrom,
  parseUserSearchQuery,
  searchUsersForAdmin,
  formatUserCard,
  userActionKeyboard,
} from "#utilities/adminUserSearch.js";

// Telegram inline javobida 50 tadan ortiq natija qabul qilmaydi
const MAX_RESULTS = 50;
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
              ? `No users matching <b>${term}</b>.`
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

export default async function search(ctx) {
  const query = ctx.inlineQuery.query;

  try {
    if (isAdminFrom(ctx.from)) {
      const userTerm = parseUserSearchQuery(query ?? "");
      if (userTerm !== null) {
        return answerAdminUserSearch(ctx, userTerm);
      }
    } else {
      const User = (await import("#model/User.js")).default;
      const blocked = await User.findOne({ telegramId: String(ctx.from.id), isBlocked: true }).select("_id");
      if (blocked) {
        return ctx.answerInlineQuery(
          [
            {
              type: "article",
              id: "blocked",
              title: "Access restricted",
              description: "You cannot use this bot",
              input_message_content: {
                message_text: "Access to this bot has been restricted.",
              },
            },
          ],
          { cache_time: 1, is_personal: true }
        );
      }
    }

    if (!query) {
      return;
    }

    const cleanedText = cleanText(query);
    const queryObj = {
      $or: [
        { cleanedName: { $regex: cleanedText, $options: "i" } },
        { cleanedKeywords: { $regex: cleanedText, $options: "i" } },
      ],
    };

    let [movies, seriesList] = await Promise.all([
      Movie.find(queryObj).select(FIELDS).limit(MAX_RESULTS).lean(),
      Series.find(queryObj).select(FIELDS).limit(MAX_RESULTS).lean(),
    ]);

    // If no results, try AI suggestions
    if (movies.length === 0 && seriesList.length === 0) {
      const aiData = await getAiSuggestions(query);
      if (aiData && (aiData.titles.length > 0 || aiData.genres.length > 0)) {
        // 1. Try searching by AI-suggested titles
        const aiTitleQuery = {
          $or: aiData.titles.map((k) => ({
            cleanedName: { $regex: cleanText(k), $options: "i" },
          })),
        };

        // bo'sh $or MongoDB'da xato beradi
        const [aiMovies, aiSeries] = aiData.titles.length
          ? await Promise.all([
              Movie.find(aiTitleQuery).select(FIELDS).limit(MAX_RESULTS).lean(),
              Series.find(aiTitleQuery).select(FIELDS).limit(MAX_RESULTS).lean(),
            ])
          : [[], []];

        if (aiMovies.length > 0 || aiSeries.length > 0) {
          movies = aiMovies;
          seriesList = aiSeries;
        } else if (buildGenreRegex(aiData.genres)) {
          // 2. Fallback to genre-based search
          const genreRegex = buildGenreRegex(aiData.genres);
          const aiGenreQuery = {
            cleanedKeywords: { $regex: genreRegex },
          };

          const [genreMovies, genreSeries] = await Promise.all([
            Movie.find(aiGenreQuery).select(FIELDS).limit(10).lean(),
            Series.find(aiGenreQuery).select(FIELDS).limit(10).lean(),
          ]);

          movies = genreMovies;
          seriesList = genreSeries;
        }
      }
    }

    const mapItem = (item, typeName) => ({
      type: "video",
      id: `${typeName.toLowerCase()}_${item._id.toString()}`,
      title: `${typeName === "Movie" ? "🎞 Movie" : "📺 Series"}: ${item.name}`,
      description: item.caption,
      video_file_id: item.teaser,
      mime_type: "video/mp4",
      caption: `\n<b>${item.name}</b>\n\n<i>${item.caption}</i>\n`,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "Watch Now", url: `https://t.me/${process.env.BOT_USERNAME}?start=${item._id}` }],
          [{ text: "Search", switch_inline_query_current_chat: "" }],
        ],
      },
    });

    const combinedResults = [
      ...movies.map((m) => mapItem(m, "Movie")),
      ...seriesList.map((s) => mapItem(s, "Series")),
    ].slice(0, MAX_RESULTS);

    // If still no results, add a "request movie" suggestion
    if (combinedResults.length === 0) {
      combinedResults.push({
        type: "article",
        id: `request_${query}`,
        title: `Request: ${query}`,
        input_message_content: {
          message_text: `🎥 <b>${query}</b> not found.\nYou can request this movie or series!`,
          parse_mode: "HTML",
        },
        description: `Click to request: ${query}`,
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: "Send Request",
                callback_data: `request_${query}`,
              },
            ],
          ],
        },
      });
    }

    await ctx.answerInlineQuery(combinedResults);
  } catch (error) {
    console.error("Error handling search:", error);
    await ctx.answerInlineQuery([
      {
        type: "article",
        id: "error",
        title: "Error",
        input_message_content: {
          message_text: "❌ Something went wrong. Please try again later.",
        },
        description: "An error occurred while searching.",
      },
    ]);
  }
}
