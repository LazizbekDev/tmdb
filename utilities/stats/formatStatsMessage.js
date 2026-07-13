import { buildRecommendations } from "#utilities/stats/recommendations.js";

const escapeHtml = (text = "") =>
  String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const fmtTime = (date) =>
  date.toLocaleString("uz-UZ", {
    timeZone: process.env.TZ || "Asia/Tashkent",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const growthLine = (label, { d1, d7, d30 }) =>
  `${label}: <b>+${d1}</b> / <b>+${d7}</b> / <b>+${d30}</b>`;

const typeIcon = (type) => (type === "movie" ? "🎥" : "🎬");

/**
 * Formats a professional multi-section HTML stats report for Telegram.
 */
export function formatStatsMessage(stats) {
  const { totals, growth, engagement, audience, support, top, generatedAt } = stats;
  const tips = buildRecommendations(stats);

  const trendingBlock =
    top.trending7.length === 0
      ? "<i>Oxirgi 7 kunda ochilish yo'q</i>"
      : top.trending7
          .map(
            (item, i) =>
              `${i + 1}. ${typeIcon(item.type)} <b>${escapeHtml(item.name)}</b> — ${item.count}`
          )
          .join("\n");

  const allTimeBlock =
    top.allTimeMovies.length === 0
      ? "<i>Ma'lumot yo'q</i>"
      : top.allTimeMovies
          .map(
            (m, i) =>
              `${i + 1}. <b>${escapeHtml(m.name)}</b> — ${m.views}`
          )
          .join("\n");

  const tipsBlock = tips.map((t, i) => `${i + 1}. ${escapeHtml(t)}`).join("\n");

  return `📊 <b>Bot statistikasi</b>
<i>${fmtTime(generatedAt)}</i>

📌 <b>Umumiy</b>
👥 Foydalanuvchilar: <b>${totals.users}</b>
🎞 Filmlar: <b>${totals.movies}</b> | 📺 Seriallar: <b>${totals.series}</b>
📦 Katalog: <b>${totals.catalog}</b>
📬 Yetib boradigan: <b>${audience.reachable}</b>

📈 <b>O'sish</b> <i>(1 / 7 / 30 kun)</i>
${growthLine("👥 User", growth.users)}
${growthLine("🎞 Film", growth.movies)}
${growthLine("📺 Serial", growth.series)}

🔥 <b>Faollik</b> <i>(birinchi ochish)</i>
Bugun: <b>${engagement.unlocks.d1}</b> ochish · <b>${engagement.activeUsers.d1}</b> unique
7 kun: <b>${engagement.unlocks.d7}</b> · <b>${engagement.activeUsers.d7}</b> unique (${engagement.weeklyActiveRate}%)
30 kun: <b>${engagement.unlocks.d30}</b> · <b>${engagement.activeUsers.d30}</b> unique
7k mix: 🎞 ${engagement.movieUnlocks.d7} | 📺 ${engagement.seriesUnlocks.d7}

👥 <b>Auditoriya</b>
✅ Obuna: <b>${audience.subscribed}</b> (${audience.subscribedRate}%)
🚫 Tark etgan: <b>${audience.leftTheBot}</b> (${audience.leftRate}%)
😴 Nofaol: <b>${audience.inactive}</b> (${audience.inactiveRate}%)
🔔 Bildirishnoma: <b>${audience.notificationsOn}</b> (${audience.notificationsRate}%)
❤️ Watchlist: <b>${audience.withWatchlist}</b> (${audience.watchlistRate}%)
🎯 Onboarding: <b>${audience.onboardingDone}</b> (${audience.onboardingRate}%)

🏆 <b>Top (7 kun)</b>
${trendingBlock}

⭐ <b>All-time filmlar</b>
${allTimeBlock}

💬 <b>Qo'llab-quvvatlash</b>
Feedback (ochiq / jami): <b>${support.openFeedback}</b> / ${support.totalFeedback}
Feedback (7k): <b>${support.feedback7}</b>
Film so'rovlari 1/7/30: <b>${support.requests.d1}</b> / <b>${support.requests.d7}</b> / <b>${support.requests.d30}</b>

💡 <b>Tavsiyalar</b>
${tipsBlock}`;
}
