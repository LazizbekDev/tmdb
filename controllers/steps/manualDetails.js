import { cancelKeyboard } from "#utilities/messages/addContentMessage.js";

// Qo'lda qo'shish kino va serialda bir xil boshlanadi: nom → tavsif → kalit so'zlar → afterKeywords
export function manualDetailSteps(kind, afterKeywords) {
  const dataKey = `${kind}Data`;

  const save = (field, nextStep, reply) => async (ctx, text) => {
    const value = field === "keywords" ? text.split(",").map((keyword) => keyword.trim()) : text;
    ctx.session[dataKey] = { ...ctx.session[dataKey], [field]: value };
    ctx.session.step = nextStep;
    await ctx.reply(reply, { reply_markup: cancelKeyboard });
  };

  return {
    [`manual_${kind}_name`]: save(
      "name",
      `manual_${kind}_caption`,
      "Name received. Please send the description/caption."
    ),
    [`manual_${kind}_caption`]: save(
      "caption",
      `manual_${kind}_keywords`,
      "Caption received. Please send the keywords (comma separated)."
    ),
    [`manual_${kind}_keywords`]: save("keywords", afterKeywords.step, afterKeywords.reply),
  };
}
