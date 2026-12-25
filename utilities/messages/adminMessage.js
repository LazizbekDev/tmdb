import { escapeHtml } from "#utilities/text.js";

// Adminga boradigan xabarlarda userni ko'rsatadi: profil havolasi va username
export const senderLabel = (from) =>
  `<a href='tg://user?id=${from.id}'>${escapeHtml(from.first_name)}</a>${from.username ? ` (@${from.username})` : ""}`;

export const replyKeyboard = (userId) => ({
  inline_keyboard: [[{ text: "💬 Reply", callback_data: `chat_with_${userId}` }]],
});

const MAX_DIGEST_REQUESTS = 5;
const MAX_TITLE_LENGTH = 60;

const shortTitle = (title) => {
  const chars = [...title.replace(/\s+/g, " ").trim()];
  return escapeHtml(chars.length > MAX_TITLE_LENGTH ? `${chars.slice(0, MAX_TITLE_LENGTH - 1).join("")}…` : chars.join(""));
};

// Har bir ochish va so'rov uchun alohida xabar o'rniga kuniga bitta xulosa
export function digestText({ opens, requests }) {
  const blocks = ["📊 <b>Kunlik xulosa</b>"];
  if (opens.total) {
    const top = opens.top.map(({ name, opens: count }) => `▪️ ${shortTitle(name)}: ${count}`);
    blocks.push([`🎬 <b>Ochilgan kontent:</b> ${opens.total} ta, ${opens.users} kishi`, ...top].join("\n"));
  }
  if (requests.length) {
    const lines = requests.slice(0, MAX_DIGEST_REQUESTS).map(({ title, users }) => `▪️ ${shortTitle(title)}: ${users} kishi`);
    const rest = requests.length - lines.length;
    blocks.push(
      [`📝 <b>Yangi so'rovlar:</b> ${requests.length} ta`, ...lines, rest > 0 && `va yana ${rest} ta`].filter(Boolean).join("\n")
    );
    blocks.push("<i>So'rovlarni paneldagi \"Talab\" bo'limida yopish mumkin.</i>");
  }
  return blocks.join("\n\n");
}
