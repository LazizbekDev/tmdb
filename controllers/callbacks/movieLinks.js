import { linkMovies, unlinkMovie } from "#utilities/movieLinks.js";
import { escapeHtml } from "#utilities/text.js";

async function skipLink(ctx) {
  delete ctx.session.step;
  delete ctx.session.linkMovieId;
  await ctx.answerCbQuery("Bog‘lash o‘tkazib yuborildi.");
  // Tugmalar allaqachon olib tashlangan bo'lishi mumkin
  await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
}

async function askPreviousPart(ctx) {
  ctx.session.step = "link_movie_search";
  ctx.session.linkMovieId = ctx.match[1];
  await ctx.answerCbQuery();
  await ctx.reply("Oldingi qism nomini yozing (masalan: Spider-Man).");
}

async function linkToPrevious(ctx) {
  const [, currentId, previousId] = ctx.match;
  const { prev, next } = await linkMovies(previousId, currentId);
  delete ctx.session.step;
  delete ctx.session.linkMovieId;
  await ctx.answerCbQuery("Bog‘landi.");
  await ctx.editMessageText(
    `🔗 <b>${escapeHtml(prev.name)}</b> → <b>${escapeHtml(next.name)}</b>\n\nUser keyingi/oldingi qismga o‘ta oladi.`,
    { parse_mode: "HTML" }
  );
}

async function unlink(ctx) {
  const movie = await unlinkMovie(ctx.match[1]);
  await ctx.answerCbQuery("Bog‘lanish uzildi.");
  await ctx.reply(movie ? `Unlinked: <b>${escapeHtml(movie.name)}</b>` : "Movie not found.", { parse_mode: "HTML" });
}

export default function registerMovieLinks(bot) {
  bot.action("link_skip", skipLink);
  bot.action(/^link_ask_([a-f0-9]{24})$/, askPreviousPart);
  bot.action(/^link_to_([a-f0-9]{24})_([a-f0-9]{24})$/, linkToPrevious);
  bot.action(/^unlink_movie_([a-f0-9]{24})$/, unlink);
}
