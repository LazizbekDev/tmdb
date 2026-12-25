import { findVideoStep } from "#controllers/steps/index.js";

export async function handleVideoOrDocument(ctx) {
  const { video, document } = ctx.message;
  if (document && !document.mime_type?.startsWith("video/")) {
    return ctx.reply("Please send a valid video file (mp4, mkv, etc.).");
  }

  const step = ctx.session?.step;
  if (!step) {
    return ctx.reply("Please start by using the /start command.");
  }

  const handleStep = findVideoStep(step);
  if (!handleStep) {
    return ctx.reply("Unknown step. Please start by using the /start command.");
  }
  return handleStep(ctx, video || document);
}
