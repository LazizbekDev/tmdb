import { searchMoviesForLink } from "#utilities/movieLinks.js";

async function findPreviousPart(ctx, text) {
  const currentId = ctx.session.linkMovieId;
  if (!currentId) {
    delete ctx.session.step;
    return ctx.reply("Bog‘lash sessiyasi tugagan.");
  }

  const movies = await searchMoviesForLink(text, currentId);
  if (movies.length === 0) {
    return ctx.reply("Film topilmadi. Boshqa nom yozing yoki /start bosing.");
  }
  await ctx.reply("Oldingi qismni tanlang:", {
    reply_markup: {
      inline_keyboard: [
        ...movies.map((movie) => [{ text: movie.name, callback_data: `link_to_${currentId}_${movie._id}` }]),
        [{ text: "O'tkazib yuborish", callback_data: "link_skip" }],
      ],
    },
  });
}

export const textSteps = { link_movie_search: findPreviousPart };
