import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import { adminNotifier } from "#utilities/admin_notifier.js";
import { getAiSuggestions } from "#utilities/aiSearch.js";
import { genresQuery, textQuery, titlesQuery } from "#utilities/catalogSearch.js";
import { lastSearch } from "#utilities/searchState.js";
import { recordSearchMiss } from "#utilities/stats/demand.js";
import { handlePagination } from "#utilities/utilities.js";

async function existsInCatalog(query) {
  if (!query) {
    return false;
  }
  const found = await Promise.all([Movie.exists(query), Series.exists(query)]);
  return found.some(Boolean);
}

const isMessageGone = (error) =>
  error?.response?.error_code === 400 &&
  /message to edit not found|message can't be edited/.test(error.response.description);

// Bitta qidiruvga bitta xabar: holat xabari yuborilgan bo'lsa, javob uning o'rniga yoziladi
function createResponder(ctx) {
  let statusId = null;

  const reply = async (text, options) => {
    if (!statusId) {
      return ctx.reply(text, options);
    }
    try {
      return await ctx.telegram.editMessageText(ctx.chat.id, statusId, undefined, text, options);
    } catch (error) {
      // User kutmasdan holat xabarini o'chirgan bo'lishi mumkin
      if (!isMessageGone(error)) {
        throw error;
      }
      return ctx.reply(text, options);
    }
  };
  const showStatus = async (text) => {
    statusId = (await ctx.reply(text)).message_id;
  };
  return { reply, showStatus };
}

async function showResults(ctx, reply, query, intro) {
  // Keyingi sahifalar shu so'rovni takrorlaydi
  lastSearch.set(ctx.from.id, query);
  await handlePagination(ctx, 1, { query, reply, header: intro ? () => `${intro}\n\n` : null });
}

async function search(ctx, text, { reply, showStatus }) {
  ctx.session.query = text;

  const direct = textQuery(text);
  if (await existsInCatalog(direct)) {
    return showResults(ctx, reply, direct);
  }

  await showStatus("🔍 Searching...");
  const suggestions = await getAiSuggestions(text);

  if (suggestions?.titles.length || suggestions?.genres.length) {
    const byTitle = titlesQuery(suggestions.titles);
    if (await existsInCatalog(byTitle)) {
      return showResults(ctx, reply, byTitle, "✨ Closest matches:");
    }

    // AI ham shu nomdagi kinoni topmadi: demak katalogda yo'q (fonda yoziladi, xatoni o'zi ushlaydi)
    recordSearchMiss(ctx.from.id, text);

    const byGenre = genresQuery(suggestions.genres);
    if (await existsInCatalog(byGenre)) {
      return showResults(ctx, reply, byGenre, "🎬 We don't have that title yet. Similar picks:");
    }
  }

  await reply("😔 Nothing found. You can use /list to browse or send a request!");
}

// Fonda ishlaydi, errorBoundary buni ko'rmaydi: xatoni o'zi ushlashi shart
export async function searchAndReply(ctx, text) {
  const responder = createResponder(ctx);
  try {
    await search(ctx, text, responder);
  } catch (error) {
    console.error("🔍 Search error:", error);
    await Promise.allSettled([
      responder.reply("Something went wrong while searching. Try again later."),
      adminNotifier(ctx, error, ctx, "Search error"),
    ]);
  }
}
