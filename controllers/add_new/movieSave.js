import Movie from "#model/MovieModel.js";
import { cleanText } from "#utilities/utilities.js";
import { postIfDue, postMovieToChannel } from "#utilities/channelPost.js";
import { linkPromptKeyboard } from "#utilities/movieLinks.js";
import { escapeHtml } from "#utilities/text.js";

async function saveMovieFromSession(ctx, kind) {
  const data = ctx.session.movieData;
  const publishAt = data.channelPublishAt ? new Date(data.channelPublishAt) : new Date();

  const movie = await Movie.create({
    name: data.name,
    cleanedName: cleanText(data.name),
    caption: data.caption,
    movieUrl: data.videoFileId,
    fileType: data.fileType,
    teaser: data.teaser || null,
    size: data.movieSize,
    duration: data.duration,
    keywords: data.keywords,
    cleanedKeywords: data.keywords.map((keyword) => cleanText(keyword)),
    accessedBy: [],
    channelPublishAt: publishAt,
  });

  const channelLine = await postIfDue(publishAt, () => postMovieToChannel(ctx.telegram, movie));

  ctx.session.step = null;
  ctx.session.movieData = null;

  const watchLink = `https://t.me/${process.env.BOT_USERNAME}?start=${movie._id}`;
  await ctx.reply(
    `✅ ${kind} movie <b>"${escapeHtml(movie.name)}"</b> botga qo‘shildi.\n${channelLine}\n\n👉 <a href="${watchLink}">Check out</a>`,
    { parse_mode: "HTML", reply_markup: linkPromptKeyboard(movie._id) }
  );
}

export const saveAiMovie = (ctx) => saveMovieFromSession(ctx, "AI");

export const saveManualMovie = (ctx) => saveMovieFromSession(ctx, "manual");
