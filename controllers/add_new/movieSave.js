import Movie from "#model/MovieModel.js";
import { cleanText } from "#utilities/utilities.js";
import { postMovieToChannel } from "#utilities/channelPost.js";
import { formatPublishAt } from "#utilities/scheduleParse.js";
import { linkPromptKeyboard } from "#utilities/movieLinks.js";

async function saveMovieFromSession(ctx, kind) {
  try {
    const {
      name,
      caption: movieCaption,
      keywords,
      videoFileId,
      fileType,
      movieSize,
      duration,
      teaser,
      channelPublishAt,
    } = ctx.session.movieData;

    const publishAt = channelPublishAt ? new Date(channelPublishAt) : new Date();

    const movie = new Movie({
      name,
      cleanedName: cleanText(name),
      caption: movieCaption,
      movieUrl: videoFileId,
      fileType,
      teaser: teaser || null,
      size: movieSize,
      duration,
      keywords,
      cleanedKeywords: keywords.map((keyword) => cleanText(keyword)),
      accessedBy: [],
      channelPublishAt: publishAt,
    });

    await movie.save();

    let postedNow = false;
    if (publishAt.getTime() <= Date.now()) {
      try {
        await postMovieToChannel(ctx.telegram, movie);
        postedNow = true;
      } catch (postErr) {
        console.error("Channel post failed, cron will retry:", postErr);
      }
    }

    ctx.session.step = null;
    ctx.session.movieData = null;

    const watchLink = `https://t.me/${process.env.BOT_USERNAME}?start=${movie._id}`;
    const channelLine = postedNow
      ? `📢 Kanalga <b>hozir</b> post qilindi.`
      : `📢 Kanalga <b>${formatPublishAt(publishAt)}</b> da post qilinadi.`;

    await ctx.reply(
      `✅ ${kind} movie <b>"${movie.name}"</b> botga qo‘shildi.\n${channelLine}\n\n👉 <a href="${watchLink}">Check out</a>`,
      {
        parse_mode: "HTML",
        reply_markup: linkPromptKeyboard(movie._id),
      }
    );

    return movie;
  } catch (error) {
    console.error(`Error saving ${kind} movie:`, error);
    await ctx.reply("❌ Failed to save the movie. Please try again.");
  }
}

export const saveAiMovie = async (ctx) => saveMovieFromSession(ctx, "AI");

export const saveManualMovie = async (ctx) => saveMovieFromSession(ctx, "manual");
