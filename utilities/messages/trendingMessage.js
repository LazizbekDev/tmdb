import { escapeHtml } from "#utilities/text.js";

export function trendingMessage(items, footer) {
  const icon = (item) => (item.type === "movie" ? "🎥" : "🎬");
  const lines = items.map((item, index) => `${index + 1}. ${icon(item)} <b>${escapeHtml(item.data.name)}</b> (${item.count} views)\n`);

  return {
    text: `<b>🔥 TRENDING THIS WEEK</b>\n\n${lines.join("")}\n<i>${footer}</i>`,
    keyboard: items.map((item) => [
      { text: `${icon(item)} Watch ${item.data.name}`, url: `https://t.me/${process.env.BOT_USERNAME}?start=${item.data._id}` },
    ]),
  };
}
