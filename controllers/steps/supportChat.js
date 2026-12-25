import Feedback from "#model/Feedback.js";
import UserSubmission from "#model/FilmRequest.js";
import toAdmin from "#controllers/feedback/toAdmin.js";
import { replyKeyboard, senderLabel } from "#utilities/messages/adminMessage.js";
import { escapeHtml } from "#utilities/text.js";

const ADMIN = "admin";

// Suhbatdosh botni bloklagan bo'lishi mumkin: yozayotgan odam buni bilishi kerak
async function deliver(ctx, send, { success, failure }) {
  try {
    await send();
  } catch (error) {
    console.error("Chat delivery failed:", error);
    return ctx.reply(failure);
  }
  return ctx.reply(success);
}

async function textToAdmin(ctx, text) {
  await Feedback.create({ userId: ctx.from.id, username: ctx.from.username, message: text });
  await ctx.telegram.sendMessage(
    process.env.ADMIN_ID,
    `💬 <b>Message from</b> ${senderLabel(ctx.from)}:\n\n${escapeHtml(text)}`,
    { parse_mode: "HTML", reply_markup: replyKeyboard(ctx.from.id) }
  );
}

async function textToUser(ctx, text, userId) {
  await ctx.telegram.sendMessage(userId, `💬 <b>Admin Message:</b>\n\n${escapeHtml(text)}`, { parse_mode: "HTML" });
  await Feedback.updateMany({ userId: Number(userId), replied: false }, { $set: { replied: true } });
}

export function sendText(ctx, text, targetId) {
  const toAdminChat = targetId === ADMIN;
  return deliver(ctx, () => (toAdminChat ? textToAdmin(ctx, text) : textToUser(ctx, text, targetId)), {
    success: toAdminChat ? "✅ Your message has been sent to the admin." : "✅ Message sent.",
    failure: "❌ Failed to send message. The user might have blocked the bot.",
  });
}

export function sendMedia(ctx, file, targetId) {
  const toAdminChat = targetId === ADMIN;
  const send = () =>
    toAdminChat
      ? ctx.telegram.sendVideo(process.env.ADMIN_ID, file.file_id, {
          caption: `💬 <b>Media from</b> ${senderLabel(ctx.from)}`,
          parse_mode: "HTML",
          reply_markup: replyKeyboard(ctx.from.id),
        })
      : ctx.telegram.sendVideo(targetId, file.file_id, {
          caption: "💬 <b>Admin sent you a media</b>",
          parse_mode: "HTML",
        });
  return deliver(ctx, send, {
    success: toAdminChat ? "✅ Your media has been sent to the admin." : "✅ Media sent.",
    failure: "❌ Failed to forward media.",
  });
}

async function submitRequest(ctx, text) {
  const { id, first_name: name } = ctx.from;
  await UserSubmission.create({ userId: id, name, request: text, timestamp: new Date() });
  await ctx.telegram.sendMessage(
    process.env.ADMIN_ID,
    `👤 <b>Feedback from:</b> ${senderLabel(ctx.from)}\n\n📝 <i>${escapeHtml(text)}</i>\n\nℹ️ to reply: <code>/reply ${id} Thanks for your feedback ☺️</code>`,
    { parse_mode: "HTML" }
  );
  delete ctx.session.step;
  await ctx.reply("Thank you! Your request has been submitted.");
}

export const textSteps = {
  awaitingFeedback: toAdmin,
  awaitingRequestName: submitRequest,
};
