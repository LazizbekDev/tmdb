import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import { adminNotifier } from "#utilities/admin_notifier.js";
import { getAiSuggestions } from "#utilities/aiSearch.js";
import { genresQuery, textQuery, titlesQuery } from "#utilities/catalogSearch.js";
import { lastSearch } from "#utilities/searchState.js";
import { recordSearchMiss } from "#utilities/stats/demand.js";
import { cleanText, handlePagination } from "#utilities/utilities.js";

async function existsInCatalog(query) {
  if (!query) {
    return false;
  }
  const found = await Promise.all([Movie.exists(query), Series.exists(query)]);
  return found.some(Boolean);
}

async function showResults(ctx, query, intro) {
  if (intro) {
    await ctx.reply(intro);
  }
  // Keyingi sahifalar shu so'rovni takrorlaydi
  lastSearch.set(ctx.from.id, query);
  await handlePagination(ctx, 1, { query });
}

async function search(ctx, text) {
  const cleanedText = cleanText(text);
  ctx.session.query = cleanedText;

  const direct = textQuery(cleanedText);
  if (await existsInCatalog(direct)) {
    return showResults(ctx, direct);
  }

  await ctx.reply("🔍 Searching with AI for better results...");
  const suggestions = await getAiSuggestions(text);

  if (suggestions?.titles.length || suggestions?.genres.length) {
    const byTitle = titlesQuery(suggestions.titles);
    if (await existsInCatalog(byTitle)) {
      return showResults(ctx, byTitle, "✨ We don't have exactly what you're looking for, but you might like these:");
    }

    // AI ham shu nomdagi kinoni topmadi: demak katalogda yo'q (fonda yoziladi, xatoni o'zi ushlaydi)
    recordSearchMiss(ctx.from.id, text);

    const byGenre = genresQuery(suggestions.genres);
    if (await existsInCatalog(byGenre)) {
      return showResults(
        ctx,
        byGenre,
        "🎬 We couldn't find that specific movie, but here are some similar ones in the same genres:"
      );
    }
  }

  await ctx.reply("😔 Nothing found even with AI. You can use /list to browse or send a request!");
}

// Fonda ishlaydi, errorBoundary buni ko'rmaydi: xatoni o'zi ushlashi shart
export async function searchAndReply(ctx, text) {
  try {
    await search(ctx, text);
  } catch (error) {
    console.error("🔍 Search error:", error);
    await Promise.allSettled([
      ctx.reply("Something went wrong while searching. Try again later."),
      adminNotifier(ctx, error, ctx, "Search error"),
    ]);
  }
}
