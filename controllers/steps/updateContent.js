import Series from "#model/SeriesModel.js";
import { updateMovie, updateTeaser } from "#controllers/add_new/movie.js";
import { nextEpisodeNumber } from "#utilities/episodes.js";
import { sendUpdateMessage } from "#utilities/updateFilm.js";

const askNext = (ctx, text, keyboard) =>
  sendUpdateMessage(ctx, text, ctx.session.targetContentId, keyboard, ctx.session.isSeriesUpdate);

const saveField = (field, nextStep, text, keyboard) => async (ctx, value) => {
  ctx.session.updateFields = { ...ctx.session.updateFields, [field]: value };
  if (nextStep) {
    ctx.session.step = nextStep;
  } else {
    delete ctx.session.step;
  }
  await askNext(ctx, text, keyboard);
};

// Serialda bitta asosiy video yo'q: epizodlar alohida boshqariladi
const movieOnly = (label, update) => async (ctx, file) => {
  if (!ctx.session.isSeriesUpdate) {
    return update(ctx, file);
  }
  await ctx.reply(`Series ${label} updates are not supported. Please update the text fields or keywords instead.`);
  await askNext(ctx, "Please choose an option for the keywords or send new keywords to update:", "keywords");
};

async function addEpisode(ctx, file) {
  const { targetContentId, isSeriesUpdate, seriesUpdateSeason: seasonNumber = "1" } = ctx.session;
  if (!targetContentId || !isSeriesUpdate) {
    return ctx.reply("Series update session expired. Please try again.");
  }
  const series = await Series.findById(targetContentId);
  if (!series) {
    return ctx.reply("Series not found. Please try again.");
  }

  // Raqam session'dan emas, bazadan olinadi: epizod o'chirilgan bo'lishi mumkin
  const season = series.series.find((item) => item.seasonNumber === seasonNumber);
  const episodeNumber = nextEpisodeNumber(season);
  const episode = { episodeNumber, fileId: file.file_id };
  if (season) {
    season.episodes.push(episode);
  } else {
    series.series.push({ seasonNumber, episodes: [episode] });
  }
  await series.save();

  await ctx.reply(
    `✅ Episode ${episodeNumber} added to Season ${seasonNumber}.\n📹 Send Episode ${Number(episodeNumber) + 1} or press Done.`,
    { reply_markup: { inline_keyboard: [[{ text: "✅ Done", callback_data: "series_update_done" }]] } }
  );
}

export const textSteps = {
  name_input: saveField(
    "name",
    "description_input",
    "Please choose an option for the description or enter a new description:",
    "description"
  ),
  description_input: saveField(
    "description",
    "keywords_input",
    "Please choose an option for the keywords or enter new keywords:",
    "keywords"
  ),
  keywords_input: saveField("keywords", null, "Update complete! Press to save changes:", "save"),
};

export const videoSteps = {
  series_update_add_episode: addEpisode,
  update_film: movieOnly("video", updateMovie),
  update_teaser: movieOnly("teaser", updateTeaser),
};
