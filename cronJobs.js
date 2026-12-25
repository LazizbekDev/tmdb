import cron from "node-cron";
import SuggestionLog from "#model/suggestion_log.js";
import User from "#model/User.js";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import { sendAdminDigest } from "#utilities/adminDigest.js";
import { suggestMovie } from "#controllers/suggestion.js";
import { isGoneError, removeBlockedUser } from "#utilities/blockedUsers.js";
import { dueChannelPostQuery, postMovieToChannel, postSeriesToChannel } from "#utilities/channelPost.js";
import { escapeHtml } from "#utilities/text.js";

const HOUR_MS = 60 * 60 * 1000;
const SUGGESTION_INTERVAL_MS = 7 * 24 * HOUR_MS;
const SEND_DELAY_MS = 50; // Telegram limiti

const REACHABLE = {
  notificationsEnabled: { $ne: false },
  inActive: { $ne: true },
  isBlocked: { $ne: true },
  captchaVerified: true,
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Cron vazifasini hech kim kutmaydi, shuning uchun xato shu yerda ushlanadi
function schedule(expression, name, job) {
  cron.schedule(expression, async () => {
    try {
      await job();
    } catch (error) {
      console.error(`❌ Cron "${name}" failed:`, error);
    }
  });
}

// Bittasidagi xato qolganlarini to'xtatmaydi
async function forEachItem(items, name, work) {
  for (const item of items) {
    try {
      await work(item);
    } catch (error) {
      console.error(`❌ Cron "${name}" failed for ${item.telegramId || item._id}:`, error);
    }
  }
}

async function publishDuePosts(telegram) {
  const query = dueChannelPostQuery(new Date());
  const [movies, seriesList] = await Promise.all([Movie.find(query), Series.find(query)]);

  const publishWith = (post) => async (content) => {
    await post(telegram, content);
    await telegram.sendMessage(process.env.ADMIN_ID, `📢 Kanalga post qilindi: <b>${escapeHtml(content.name)}</b>`, {
      parse_mode: "HTML",
      disable_notification: true,
    });
  };
  await forEachItem(movies, "channel posts", publishWith(postMovieToChannel));
  await forEachItem(seriesList, "channel posts", publishWith(postSeriesToChannel));
}

async function sendWeeklySuggestions(bot) {
  const now = new Date();
  const log = await SuggestionLog.findOne();
  if (!log) {
    await SuggestionLog.create({ lastRun: now });
    return;
  }
  // 1 soatlik zaxira: aks holda millisekund farqi tufayli 8-kunga surilib ketadi
  if (now - new Date(log.lastRun) < SUGGESTION_INTERVAL_MS - HOUR_MS) {
    return;
  }

  const users = await User.find(REACHABLE).select("telegramId").lean();
  if (!users.length) {
    return;
  }
  await forEachItem(users, "suggestions", async ({ telegramId }) => {
    await suggestMovie(bot, telegramId);
    await sleep(SEND_DELAY_MS);
  });

  log.lastRun = now;
  await log.save();
  console.log(`✅ Suggestions sent to ${users.length} users.`);
}

async function sendWatchlistReminder(telegram, { telegramId, savedMovies }) {
  const contentId = savedMovies[Math.floor(Math.random() * savedMovies.length)];
  const content =
    (await Movie.findById(contentId).select("name").lean()) ||
    (await Series.findById(contentId).select("name").lean());
  if (!content) {
    return;
  }

  const text = `🍿 <b>Don't forget your watchlist!</b>\n\nYou saved <b>${escapeHtml(content.name)}</b> a while ago. Want to watch it now?\n\n🎬 <i>Tap the button below to start!</i>`;
  try {
    await telegram.sendMessage(telegramId, text, {
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "▶️ Watch Now", url: `https://t.me/${process.env.BOT_USERNAME}?start=${content._id}` }],
          [{ text: "📜 See Full Watchlist", callback_data: "watch_list_1" }],
        ],
      },
    });
  } catch (error) {
    if (!isGoneError(error)) {
      throw error;
    }
    await removeBlockedUser(telegramId);
  }
}

async function sendWatchlistReminders(telegram) {
  const users = await User.find({ ...REACHABLE, savedMovies: { $exists: true, $not: { $size: 0 } } })
    .select("telegramId savedMovies")
    .lean();
  await forEachItem(users, "watchlist reminders", async (user) => {
    await sendWatchlistReminder(telegram, user);
    await sleep(SEND_DELAY_MS);
  });
  console.log(`✅ Watchlist reminders processed for ${users.length} users.`);
}

export function setupCronJobs(bot) {
  schedule("* * * * *", "channel posts", () => publishDuePosts(bot.telegram));
  // Vaqti kelganini o'zi tekshiradi, kuniga bir marta yuboradi
  schedule("*/15 * * * *", "admin digest", () => sendAdminDigest(bot.telegram));
  // Har kuni tekshiriladi, 7 kunda bir yuboriladi
  schedule("0 13 * * *", "suggestions", () => sendWeeklySuggestions(bot));
  schedule("0 15 */3 * *", "watchlist reminders", () => sendWatchlistReminders(bot.telegram));
}
