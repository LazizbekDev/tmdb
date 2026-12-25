import { escapeHtml } from "#utilities/text.js";

// Adminga boradigan xabarlarda userni ko'rsatadi: profil havolasi va username
export const senderLabel = (from) =>
  `<a href='tg://user?id=${from.id}'>${escapeHtml(from.first_name)}</a>${from.username ? ` (@${from.username})` : ""}`;

export const replyKeyboard = (userId) => ({
  inline_keyboard: [[{ text: "💬 Reply", callback_data: `chat_with_${userId}` }]],
});
