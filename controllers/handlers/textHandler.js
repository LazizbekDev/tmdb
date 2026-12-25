import { findTextStep } from "#controllers/steps/index.js";
import { searchAndReply } from "#controllers/textSearch.js";

export async function handleTextInput(ctx) {
  const { text } = ctx.message;

  if (text === "/endchat") {
    delete ctx.session.step;
    return ctx.reply("❌ Chat session closed.");
  }

  const handleStep = findTextStep(ctx.session?.step);
  if (handleStep) {
    return handleStep(ctx, text);
  }

  // Kutilmaydi: sekin AI qidiruvi boshqa userlarni to'xtatib turmasin.
  // Session'ga faqat birinchi await'gacha yozadi, xatoni o'zi ushlaydi.
  searchAndReply(ctx, text);
}
