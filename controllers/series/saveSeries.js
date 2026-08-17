import Series from "#model/SeriesModel.js";
import { cleanText } from "#utilities/utilities.js";
import { postSeriesToChannel } from "#utilities/channelPost.js";
import { formatPublishAt } from "#utilities/scheduleParse.js";

export default async function saveSeries(ctx) {
  const seriesData = ctx.session.seriesData || ctx.session;
  const publishAt = seriesData.channelPublishAt
    ? new Date(seriesData.channelPublishAt)
    : new Date();

  const newSeries = new Series({
    name: seriesData.name || seriesData.seriesName,
    cleanedName: cleanText(seriesData.name || seriesData.seriesName),
    caption: seriesData.caption,
    keywords: seriesData.keywords,
    cleanedKeywords: Array.isArray(seriesData.keywords)
      ? seriesData.keywords.map((k) => cleanText(k))
      : (seriesData.keywords || "").split(",").map((k) => cleanText(k)),
    teaser: seriesData.teaser,
    series: seriesData.seasons && seriesData.seasons.length > 0
      ? seriesData.seasons
      : [
          {
            seasonNumber: seriesData.seasonNumber || "1",
            episodes: seriesData.episodes || [],
          },
        ],
    channelPublishAt: publishAt,
  });

  await newSeries.save();

  let postedNow = false;
  if (publishAt.getTime() <= Date.now()) {
    try {
      await postSeriesToChannel(ctx.telegram, newSeries);
      postedNow = true;
    } catch (postErr) {
      console.error("Channel post failed, cron will retry:", postErr);
    }
  }

  const watchLink = `https://t.me/${process.env.BOT_USERNAME}?start=${newSeries._id}`;
  const channelLine = postedNow
    ? "📢 Kanalga <b>hozir</b> post qilindi."
    : `📢 Kanalga <b>${formatPublishAt(publishAt)}</b> da post qilinadi.`;
  const replyMessage = `<b>${newSeries.name.toUpperCase()}</b> saved successfully!\n${channelLine}\n🔗 <a href='${watchLink}'>Click to watch</a>`;

  if (newSeries.teaser) {
    await ctx.replyWithVideo(newSeries.teaser, {
      caption: replyMessage,
      reply_markup: {
        remove_keyboard: true,
      },
      parse_mode: "HTML",
    });
  } else {
    await ctx.reply(replyMessage, {
      reply_markup: {
        remove_keyboard: true,
      },
      parse_mode: "HTML",
    });
  }

  ctx.session.step = null;
  ctx.session.seriesData = null;
}
