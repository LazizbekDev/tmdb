import Series from "#model/SeriesModel.js";
import { nextEpisodeNumber, nextSeasonNumber, sortEpisodes, sortSeasons } from "#utilities/episodes.js";
import { escapeHtml } from "#utilities/text.js";

// Shundan keyin kelgan har bir video shu faslga epizod bo'lib yoziladi (steps/updateContent.js)
function startAddingEpisodes(ctx, seriesId, seasonNumber) {
  ctx.session.step = "series_update_add_episode";
  ctx.session.targetContentId = seriesId;
  ctx.session.isSeriesUpdate = true;
  ctx.session.seriesUpdateSeason = seasonNumber;
}

async function askEpisodeVideo(ctx) {
  const seriesId = ctx.match[1];
  const series = await Series.findById(seriesId);
  if (!series) {
    return ctx.answerCbQuery("Series not found.");
  }

  const lastSeason = sortSeasons(series.series).at(-1);
  const seasonNumber = lastSeason?.seasonNumber || "1";
  const episodeNumber = nextEpisodeNumber(lastSeason);

  startAddingEpisodes(ctx, seriesId, seasonNumber);
  await ctx.answerCbQuery("Ready to add a new episode.");
  await ctx.reply(`📹 Send the video for Season ${seasonNumber}, Episode ${episodeNumber}.`);
}

async function askNewSeasonVideo(ctx) {
  const seriesId = ctx.match[1];
  const series = await Series.findById(seriesId).select("name series").lean();
  if (!series) {
    return ctx.answerCbQuery("Serial topilmadi.", { show_alert: true });
  }

  const seasonNumber = nextSeasonNumber(series.series);
  startAddingEpisodes(ctx, seriesId, seasonNumber);
  await ctx.answerCbQuery();
  await ctx.reply(
    `📹 <b>${escapeHtml(series.name)}</b>, ${seasonNumber}-fasl.\nEpizodlarni 1-qismdan boshlab tartib bilan yuboring. Har biri darhol saqlanadi.`,
    {
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: [[{ text: "✅ Done", callback_data: "series_update_done" }]] },
    }
  );
}

async function listEpisodes(ctx) {
  const seriesId = ctx.match[1];
  const series = await Series.findById(seriesId).select("name series").lean();
  if (!series) {
    return ctx.answerCbQuery("Series not found.");
  }

  await ctx.answerCbQuery("Select an episode to delete.");
  const rows = sortSeasons(series.series).flatMap(({ seasonNumber, episodes }) =>
    sortEpisodes(episodes).map(({ episodeNumber }) => [
      {
        text: `S${seasonNumber}E${episodeNumber}`,
        callback_data: `delete_episode_${seriesId}_${seasonNumber}_${episodeNumber}`,
      },
    ])
  );
  rows.push([{ text: "↩️ Back", callback_data: `leave_film_${seriesId}` }]);

  await ctx.reply(`Manage episodes for <b>${escapeHtml(series.name)}</b>:`, {
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: rows },
  });
}

async function deleteEpisode(ctx) {
  const [, seriesId, seasonNumber, episodeNumber] = ctx.match;
  const series = await Series.findById(seriesId);
  if (!series) {
    return ctx.answerCbQuery("Series not found.");
  }
  const season = series.series.find((item) => item.seasonNumber === seasonNumber);
  if (!season) {
    return ctx.answerCbQuery("Season not found.");
  }

  // Qolgan epizodlar 1 dan boshlab qayta raqamlanadi: pleyer tugmalari ketma-ketlikka tayanadi
  season.episodes = sortEpisodes(season.episodes.filter((item) => item.episodeNumber !== episodeNumber)).map(
    (episode, index) => ({ ...episode._doc, episodeNumber: String(index + 1) })
  );
  await series.save();
  await ctx.answerCbQuery(`✅ Deleted Season ${seasonNumber}, Episode ${episodeNumber}.`);

  const remaining = season.episodes.length;
  await ctx.reply(
    `🗑 Episode ${episodeNumber} removed from Season ${seasonNumber}.\n` +
      `📊 Remaining episodes: ${remaining}\n` +
      `➕ Next episode to add will be: Episode ${remaining + 1}`,
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: "➕ Add Next Episode", callback_data: `add_episode_${seriesId}` }],
          [{ text: "🗂 Manage Episodes", callback_data: `manage_episodes_${seriesId}` }],
        ],
      },
    }
  );
}

async function finishSeriesUpdate(ctx) {
  delete ctx.session.seriesUpdateSeason;
  delete ctx.session.targetContentId;
  delete ctx.session.isSeriesUpdate;
  delete ctx.session.step;
  await ctx.answerCbQuery("Series update completed.");
  await ctx.reply("Series update session finished. You can continue with other updates or save changes.");
}

export default function registerEpisodes(bot) {
  bot.action(/^add_episode_([a-f0-9]{24})$/, askEpisodeVideo);
  bot.action(/^new_season_([a-f0-9]{24})$/, askNewSeasonVideo);
  bot.action(/^manage_episodes_([a-f0-9]{24})$/, listEpisodes);
  bot.action(/^delete_episode_([a-f0-9]{24})_([^_]+)_([^_]+)$/, deleteEpisode);
  bot.action("series_update_done", finishSeriesUpdate);
}
