import { manualDetailSteps } from "#controllers/steps/manualDetails.js";
import { generateMediaInfoWithAI } from "#utilities/aiSearch.js";
import { askChannelSchedule } from "#utilities/channelSchedule.js";
import { aiDetailsText, skipTeaserKeyboard } from "#utilities/messages/addContentMessage.js";
import { processVideoData } from "#utilities/videoFormatter.js";

async function generateDetails(ctx, title) {
  await ctx.reply("Generating movie details with AI... Please wait ⏳");
  const details = await generateMediaInfoWithAI(title, false);
  if (!details) {
    return ctx.reply("Failed to generate AI info. Please try again or use manual add.");
  }
  const { name, caption, keywords } = details;
  Object.assign(ctx.session.movieData, { name, caption, keywords });
  await ctx.reply(aiDetailsText(details));
  await askChannelSchedule(ctx, "ai_movie");
}

const receiveVideo = (nextStep, skipCallback) => async (ctx, file) => {
  ctx.session.movieData = { ...ctx.session.movieData, ...processVideoData(file) };
  ctx.session.step = nextStep;
  await ctx.reply("Video received. Please send the teaser video.", {
    reply_markup: skipTeaserKeyboard(skipCallback),
  });
};

async function receiveAiTeaser(ctx, file) {
  ctx.session.movieData.teaser = file.file_id;
  ctx.session.step = "ai_movie_name";
  await ctx.reply("Teaser received. Now, please send the Movie Name so AI can generate the details.");
}

async function receiveManualTeaser(ctx, file) {
  ctx.session.movieData.teaser = file.file_id;
  await askChannelSchedule(ctx, "manual_movie");
}

export const textSteps = {
  ai_movie_name: generateDetails,
  ...manualDetailSteps("movie", {
    step: "manual_movie_video",
    reply: "Keywords received. Please send the main video file.",
  }),
};

export const videoSteps = {
  ai_movie_video: receiveVideo("ai_movie_teaser", "skip_teaser_movie"),
  ai_movie_teaser: receiveAiTeaser,
  manual_movie_video: receiveVideo("manual_movie_teaser", "skip_teaser_manual_movie"),
  manual_movie_teaser: receiveManualTeaser,
};
