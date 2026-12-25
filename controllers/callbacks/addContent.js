import add from "#controllers/add_new/main.js";
import { askChannelSchedule, handleScheduleCallback } from "#utilities/channelSchedule.js";
import { cancelKeyboard } from "#utilities/messages/addContentMessage.js";

const FLOWS = {
  ai_add_movie: {
    step: "ai_movie_video",
    answer: "Adding a movie with AI.",
    text: "🤖 Please send the main video file (mp4, mkv, etc.) for the movie.",
  },
  manual_add_movie: {
    step: "manual_movie_name",
    answer: "Adding a movie manually.",
    text: "✍️ Please send the Name of the movie.",
  },
  ai_add_series: {
    step: "ai_series_name",
    answer: "Adding a series with AI.",
    text: "🤖 Please send the Name of the series.",
  },
  manual_add_series: {
    step: "manual_series_name",
    answer: "Adding a series manually.",
    text: "✍️ Please send the Name of the series.",
  },
};

async function startFlow(ctx) {
  const { step, answer, text } = FLOWS[ctx.match[0]];
  await ctx.answerCbQuery(answer);
  await ctx.editMessageText(text, { reply_markup: cancelKeyboard });
  ctx.session.step = step;
}

async function cancelFlow(ctx) {
  await ctx.answerCbQuery("Action cancelled.");
  delete ctx.session.step;
  delete ctx.session.movieData;
  delete ctx.session.seriesData;
  delete ctx.session.pendingSaveType;
  delete ctx.session.linkMovieId;
  await ctx.editMessageText("❌ Action cancelled successfully.");
}

async function skipAiTeaser(ctx) {
  await ctx.answerCbQuery("Teaser skipped.");
  await ctx.editMessageText("Teaser skipped. Now, please send the Movie Name so AI can generate the details.");
  ctx.session.step = "ai_movie_name";
}

async function skipManualTeaser(ctx) {
  await ctx.answerCbQuery("Teaser skipped.");
  await askChannelSchedule(ctx, "manual_movie");
}

async function finishSeries(ctx) {
  await ctx.answerCbQuery("Series episodes done.");
  await askChannelSchedule(ctx, "series");
}

async function startNextSeason(ctx) {
  await ctx.answerCbQuery("Next season.");
  const { seriesData } = ctx.session;
  if (!seriesData) {
    return;
  }

  seriesData.currentSeasonIndex += 1;
  seriesData.currentEpisodeNumber = 1;
  const seasonNumber = seriesData.currentSeasonIndex + 1;
  seriesData.seasons.push({ seasonNumber: String(seasonNumber), episodes: [] });
  await ctx.editMessageText(
    `Ready for Season ${seasonNumber}. Please send the video for Season ${seasonNumber}, Episode 1.`
  );
}

async function askSeriesForNewSeason(ctx) {
  await ctx.answerCbQuery();
  await ctx.reply("Please provide the series name for which you want to add a new season.", {
    reply_markup: cancelKeyboard,
  });
  ctx.session.step = "awaitingSeriesForNewSeason";
}

export default function registerAddContent(bot) {
  bot.action("add", add);
  bot.action(/^(?:ai|manual)_add_(?:movie|series)$/, startFlow);
  bot.action("cancel_add", cancelFlow);
  bot.action("skip_teaser_movie", skipAiTeaser);
  bot.action("skip_teaser_manual_movie", skipManualTeaser);
  bot.action("done_series", finishSeries);
  bot.action("next_season_add", startNextSeason);
  bot.action("add_season", askSeriesForNewSeason);
  // Eski xabarlardagi tugma
  bot.action("add_series", (ctx) => ctx.answerCbQuery("Use the new menu."));
  bot.action(/^schedule_(?:now|tomorrow|custom)$/, (ctx) => handleScheduleCallback(ctx, ctx.match[0]));
}
