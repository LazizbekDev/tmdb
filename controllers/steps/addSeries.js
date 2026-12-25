import toAdmin from "#controllers/feedback/toAdmin.js";
import episodes from "#controllers/series/episodes.js";
import saveSeries from "#controllers/series/saveSeries.js";
import addNewEpisode from "#controllers/series/seasons/add_new.js";
import saveNewSeason from "#controllers/series/seasons/saveSeason.js";
import { manualDetailSteps } from "#controllers/steps/manualDetails.js";
import { generateMediaInfoWithAI } from "#utilities/aiSearch.js";
import { aiDetailsText, cancelKeyboard } from "#utilities/messages/addContentMessage.js";

async function generateDetails(ctx, title) {
  await ctx.reply("Generating series details with AI... Please wait ⏳");
  const details = await generateMediaInfoWithAI(title, true);
  if (!details) {
    return ctx.reply("Failed to generate AI info. Please try again or use manual add.");
  }
  const { name, caption, keywords } = details;
  ctx.session.seriesData = { ...ctx.session.seriesData, name, caption, keywords };
  ctx.session.step = "ai_series_teaser";
  await ctx.reply(`${aiDetailsText(details)}\n\nPlease send the teaser video.`, { reply_markup: cancelKeyboard });
}

async function receiveTeaser(ctx, file) {
  ctx.session.seriesData = { ...ctx.session.seriesData, teaser: file.file_id };
  ctx.session.step = "series_episodes";
  await ctx.reply("Teaser received. Please send the video for Season 1, Episode 1.");
}

const onDone = (save) => async (ctx, text) => {
  if (text === "Done") {
    await save(ctx);
  }
};

export const textSteps = {
  ai_series_name: generateDetails,
  ...manualDetailSteps("series", {
    step: "manual_series_teaser",
    reply: "Keywords received. Please send the teaser video.",
  }),
  awaitingSeriesForNewSeason: toAdmin,
  awaitingSeriesFiles: onDone(saveSeries),
  awaitingNewSeasonDetails: onDone(saveNewSeason),
};

export const videoSteps = {
  ai_series_teaser: receiveTeaser,
  manual_series_teaser: receiveTeaser,
  ai_series_episodes: episodes,
  manual_series_episodes: episodes,
  series_episodes: episodes,
  awaitingSeriesFiles: episodes,
  awaitingNewSeasonDetails: addNewEpisode,
};
