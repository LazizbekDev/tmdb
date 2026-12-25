import { adminNotifier } from "#utilities/admin_notifier.js";
import { isAdminFrom } from "#utilities/adminUserSearch.js";
import { escapeHtml } from "#utilities/text.js";

const errorText = (from) =>
  isAdminFrom(from)
    ? "⚠️ Xatolik yuz berdi. Qayta urinib ko'ring."
    : "⚠️ Something went wrong. Please try again later.";

const inlineErrorResult = {
  type: "article",
  id: "error",
  title: "Error",
  description: "An error occurred while searching.",
  input_message_content: { message_text: "❌ Something went wrong. Please try again later." },
};

// Xato qayerda chiqqanini ko'rsatadi. User xabarining matni kirmaydi, faqat buyruq nomi.
function describeUpdate(ctx) {
  if (ctx.callbackQuery) {
    return `callback ${ctx.callbackQuery.data}`;
  }
  const command = ctx.message?.text?.match(/^\/\w+/)?.[0];
  if (command) {
    return command;
  }
  return ctx.session?.step ? `${ctx.updateType}, step ${ctx.session.step}` : ctx.updateType;
}

function replyWithError(ctx) {
  if (ctx.inlineQuery) {
    return ctx.answerInlineQuery([inlineErrorResult]);
  }
  if (ctx.callbackQuery) {
    // Inline xabar tugmasida chat yo'q: javob faqat tugmaning o'zida chiqadi
    return ctx.chat
      ? Promise.all([ctx.reply(errorText(ctx.from)), ctx.answerCbQuery()])
      : ctx.answerCbQuery(errorText(ctx.from));
  }
  // Boshqa yangilanishlarda (masalan chat_member) ctx.chat kanal bo'lishi mumkin, u yerga yozilmaydi
  return ctx.message ? ctx.reply(errorText(ctx.from)) : null;
}

// Handler'lar xatosi shu yerda ushlanadi, har birida alohida try/catch kerak emas.
// Session'dan keyin ulanadi: xato bo'lsa ham session saqlanadi.
export async function errorBoundary(ctx, next) {
  try {
    await next();
  } catch (error) {
    const location = describeUpdate(ctx);
    console.error(`❌ Handler error (${location}):`, error);
    // Telegram ishlamayotgan bo'lsa javob ham ketmaydi, bu asl xatoni yashirmasin
    await Promise.allSettled([replyWithError(ctx), adminNotifier(ctx, error, ctx, escapeHtml(location))]);
  }
}
