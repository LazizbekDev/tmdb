import * as addMovie from "#controllers/steps/addMovie.js";
import * as addSeries from "#controllers/steps/addSeries.js";
import * as deleteContent from "#controllers/steps/deleteContent.js";
import * as linkMovie from "#controllers/steps/linkMovie.js";
import * as schedule from "#controllers/steps/schedule.js";
import * as supportChat from "#controllers/steps/supportChat.js";
import * as updateContent from "#controllers/steps/updateContent.js";

// ctx.session.step qiymati → handler(ctx, matn yoki fayl)
const TEXT_STEPS = {
  ...addMovie.textSteps,
  ...addSeries.textSteps,
  ...linkMovie.textSteps,
  ...schedule.textSteps,
  ...supportChat.textSteps,
  ...updateContent.textSteps,
};

const VIDEO_STEPS = {
  ...addMovie.videoSteps,
  ...addSeries.videoSteps,
  ...updateContent.videoSteps,
};

// Oxirida ID bor qadamlar: handler(ctx, matn yoki fayl, ID)
const PREFIXED_TEXT_STEPS = {
  chatting_with_: supportChat.sendText,
  awaitingDelete_: deleteContent.confirmDeletion,
};

const PREFIXED_VIDEO_STEPS = {
  chatting_with_: supportChat.sendMedia,
};

function findStep(step, exact, prefixed) {
  if (!step) {
    return null;
  }
  if (Object.hasOwn(exact, step)) {
    return exact[step];
  }
  const prefix = Object.keys(prefixed).find((key) => step.startsWith(key));
  return prefix ? (ctx, input) => prefixed[prefix](ctx, input, step.slice(prefix.length)) : null;
}

export const findTextStep = (step) => findStep(step, TEXT_STEPS, PREFIXED_TEXT_STEPS);
export const findVideoStep = (step) => findStep(step, VIDEO_STEPS, PREFIXED_VIDEO_STEPS);
