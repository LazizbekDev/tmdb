import caption from "#utilities/caption.js";
import { formatPublishAt } from "#utilities/scheduleParse.js";
import { escapeHtml } from "#utilities/text.js";

function seriesChannelCaption(series) {
  const firstSeason = series.series?.[0];
  const seasonNumber = firstSeason?.seasonNumber || "1";
  const episodeCount = firstSeason?.episodes?.length || 0;
  const keywords = Array.isArray(series.keywords) ? series.keywords.join(", ") : (series.keywords || "");

  return `
🎞️ <b><a href="https://t.me/${process.env.BOT_USERNAME}?start=${series._id}">${escapeHtml(series.name)}</a></b>

📀 <b>Season ${seasonNumber}</b>
🎬 <b>Total Episodes:</b> ${episodeCount}

<i>${escapeHtml(series.caption || "")}</i>

<blockquote>${escapeHtml(keywords)}</blockquote>
`;
}

export async function postMovieToChannel(telegram, movie) {
  const fileId = movie.teaser || movie.movieUrl;
  if (!fileId) {
    throw new Error(`No video to post for movie ${movie._id}`);
  }

  await telegram.sendVideo(process.env.ID, fileId, {
    caption: caption(movie),
    parse_mode: "HTML",
  });

  movie.channelPostedAt = new Date();
  await movie.save();
  return true;
}

export async function postSeriesToChannel(telegram, series) {
  const fileId = series.teaser || series.series?.[0]?.episodes?.[0]?.fileId;
  if (!fileId) {
    throw new Error(`No video to post for series ${series._id}`);
  }

  await telegram.sendVideo(process.env.ID, fileId, {
    caption: seriesChannelCaption(series),
    parse_mode: "HTML",
  });

  series.channelPostedAt = new Date();
  await series.save();
  return true;
}

export function dueChannelPostQuery(now = new Date()) {
  return {
    channelPublishAt: { $exists: true, $type: "date", $lte: now },
    $or: [
      { channelPostedAt: null },
      { channelPostedAt: { $exists: false } },
    ],
  };
}

// Vaqti kelgan bo'lsa darhol chiqaradi, admin uchun natija matnini qaytaradi.
// Post ketmasa kontent baribir saqlangan bo'ladi: cron keyinroq qayta urinadi.
export async function postIfDue(publishAt, post) {
  if (publishAt.getTime() <= Date.now()) {
    try {
      await post();
      return "📢 Kanalga <b>hozir</b> post qilindi.";
    } catch (error) {
      console.error("Channel post failed, cron will retry:", error);
    }
  }
  return `📢 Kanalga <b>${formatPublishAt(publishAt)}</b> da post qilinadi.`;
}
