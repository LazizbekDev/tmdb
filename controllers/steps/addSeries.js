import Series from "#model/SeriesModel.js";
import episodes from "#controllers/series/episodes.js";
import saveSeries from "#controllers/series/saveSeries.js";
import { manualDetailSteps } from "#controllers/steps/manualDetails.js";
import { generateMediaInfoWithAI } from "#utilities/aiSearch.js";
import { titlesQuery } from "#utilities/catalogSearch.js";
import { nextSeasonNumber } from "#utilities/episodes.js";
import { aiDetailsText, cancelKeyboard } from "#utilities/messages/addContentMessage.js";

const MAX_SERIES_CHOICES = 10;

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

async function finishFiles(ctx, text) {
  if (text === "Done") {
    await saveSeries(ctx);
  }
}

// Qadam tozalanmaydi: kerakli serial chiqmasa, admin boshqa nom yozib ko'radi
async function chooseSeriesForNewSeason(ctx, title) {
  const query = titlesQuery([title]);
  const found = query ? await Series.find(query).select("name series").limit(MAX_SERIES_CHOICES).lean() : [];
  if (found.length === 0) {
    return ctx.reply("Serial topilmadi. Nomini inglizcha, boshqacha yozib ko'ring.", { reply_markup: cancelKeyboard });
  }
  await ctx.reply("Qaysi serialga yangi fasl qo'shiladi? Ro'yxatda bo'lmasa, nomini aniqroq yozing.", {
    reply_markup: {
      inline_keyboard: [
        ...found.map(({ _id, name, series }) => [
          { text: `${name} (${nextSeasonNumber(series)}-fasl)`, callback_data: `new_season_${_id}` },
        ]),
        ...cancelKeyboard.inline_keyboard,
      ],
    },
  });
}

export const textSteps = {
  ai_series_name: generateDetails,
  ...manualDetailSteps("series", {
    step: "manual_series_teaser",
    reply: "Keywords received. Please send the teaser video.",
  }),
  awaitingSeriesForNewSeason: chooseSeriesForNewSeason,
  awaitingSeriesFiles: finishFiles,
};

export const videoSteps = {
  ai_series_teaser: receiveTeaser,
  manual_series_teaser: receiveTeaser,
  ai_series_episodes: episodes,
  manual_series_episodes: episodes,
  series_episodes: episodes,
  awaitingSeriesFiles: episodes,
};
