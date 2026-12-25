import { escapeHtml } from "#utilities/text.js";

const linkList = (title, items, botUsername) =>
  items.length
    ? `<b>${title}</b>\n${items
        .map(({ _id, name }, i) => `${i + 1}. <a href="https://t.me/${botUsername}?start=${_id}">${escapeHtml(name)}</a>\n`)
        .join("")}\n`
    : "";

export const contentCaption = ({ name, caption }, { botUsername, similar, trending }) =>
  `🎬 <b>${escapeHtml(name.toUpperCase())}</b>\n\n` +
  linkList("🔗 Similar Picks:", similar, botUsername) +
  linkList("🔥 This Week's Picks:", trending, botUsername) +
  `<i>${escapeHtml(caption || "")}</i>`;

export const contentNotFoundText =
  "<b>⚠️ CONTENT NOT FOUND</b>\n\nSorry, the movie or series you are looking for doesn't exist or has been removed.\n\nTry searching for something else or explore our full library! 🍿";

export const contentNotFoundKeyboard = {
  inline_keyboard: [
    [{ text: "🔍 Search Again", switch_inline_query_current_chat: "" }],
    [{ text: "📜 Browse Movie List", callback_data: "page_1" }],
  ],
};
