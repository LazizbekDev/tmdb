import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import User from "#model/User.js";
import UserSubmission from "#model/FilmRequest.js";
import { adminNotifier } from "#utilities/admin_notifier.js";
import { getContentById, sendUpdateMessage } from "#utilities/updateFilm.js";
import { handlePagination, checkIsAdmin, findContentById, getWatchlistToggleButton, generateInteractiveKeyboard } from "#utilities/utilities.js";
import { getWeeklyTrendingItems } from "#utilities/trending.js";
import { generateHeader } from "#controllers/list/formatList.js";
import { handleOnboardingCallback, isOnboardingCallback, startOnboarding } from "#controllers/handlers/onboardingHandler.js";
import { settingsText, buildSettingsKeyboard } from "#utilities/messages/settingsMessage.js";

// Interactive button prefixes that should NOT be preserved (they get rebuilt fresh)
const INTERACTIVE_PREFIXES = [
  "reaction_liked_",
  "reaction_not_me_",
  "save_later_",
  "remove_later_",
  "delete_",
  "update_",
  "mlink_",
  "link_ask_",
  "unlink_movie_",
  "check_membership",
  "settings_",
  "request_",
  "add_episode_",
  "manage_episodes_",
  "delete_episode_",
  "series_update_done",
];

function preservePaginationRows(ctx) {
  const inlineKeyboard = ctx.callbackQuery?.message?.reply_markup?.inline_keyboard || [];
  return inlineKeyboard.filter((row = []) =>
    row.every((button) => {
      if (!button) {return true;}
      // Remove Search / Story share rows
      if (button.switch_inline_query_current_chat !== undefined || button.web_app) {return false;}
      const data = button.callback_data || "";
      // Remove any row that contains an interactive action button
      return !INTERACTIVE_PREFIXES.some((prefix) => data.startsWith(prefix));
    })
  );
}

export function handleCallbackQueries(bot) {
  bot.on("callback_query", async (ctx) => {
    const callbackData = ctx.callbackQuery.data;
    const userId = ctx.from.id;
    // Inline xabar tugmasida message bo'lmaydi
    const messageId = ctx.callbackQuery.message?.message_id;
    const chatId = ctx.callbackQuery.message?.chat.id;

    try {
      if (isOnboardingCallback(callbackData)) {
        const handled = await handleOnboardingCallback(ctx, callbackData);
        if (handled !== false) {
          return;
        }
      } else if (callbackData === "settings_notify_on") {
        await User.updateOne({ telegramId: userId.toString() }, { $set: { notificationsEnabled: true } });
        const user = await User.findOne({ telegramId: userId.toString() });
        await ctx.answerCbQuery("Notifications enabled.", { show_alert: true });
        await ctx.editMessageText(settingsText(user), {
          parse_mode: "HTML",
          reply_markup: { inline_keyboard: buildSettingsKeyboard(user) },
        });
      } else if (callbackData === "settings_notify_off") {
        await User.updateOne({ telegramId: userId.toString() }, { $set: { notificationsEnabled: false } });
        const user = await User.findOne({ telegramId: userId.toString() });
        await ctx.answerCbQuery("Notifications disabled.", { show_alert: true });
        await ctx.editMessageText(settingsText(user), {
          parse_mode: "HTML",
          reply_markup: { inline_keyboard: buildSettingsKeyboard(user) },
        });
      } else if (callbackData === "settings_genres") {
        await User.findOne({ telegramId: userId.toString() });
        await ctx.answerCbQuery();
        await ctx.editMessageText("🎭 <b>Favorite genres</b>\n\nYou can update your preferences later from onboarding. Re-run onboarding to choose them again.", {
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [[{ text: "🔄 Restart onboarding", callback_data: "settings_reonboard" }]],
          },
        });
      } else if (callbackData === "settings_reonboard") {
        const user = await User.findOne({ telegramId: userId.toString() });
        await ctx.answerCbQuery("Restarting onboarding.");
        await ctx.editMessageText("🧭 Let's set up your taste again.", { parse_mode: "HTML" });
        await startOnboarding(ctx, user);
      } else if (callbackData.startsWith("reaction_liked_")) {
        const contentId = callbackData.replace("reaction_liked_", "");
        const content = await findContentById(Movie, Series, contentId);
        if (!content) {
          return ctx.answerCbQuery("Content not found.");
        }

        const isAdmin = checkIsAdmin(ctx);
        const user = await User.findOne({ telegramId: userId.toString() });
        const isInWatchlist = user?.savedMovies?.includes(contentId);
        const keyboard = await generateInteractiveKeyboard(ctx, content, isInWatchlist, isAdmin, "liked");

        await ctx.answerCbQuery("👍 We’ll keep finding picks like this for you.");
        const preservedRows = preservePaginationRows(ctx);
        await ctx.telegram.editMessageReplyMarkup(chatId, messageId, null, { inline_keyboard: [...preservedRows, ...keyboard] });
      } else if (callbackData.startsWith("reaction_not_me_")) {
        const contentId = callbackData.replace("reaction_not_me_", "");
        const content = await findContentById(Movie, Series, contentId);
        if (!content) {
          return ctx.answerCbQuery("Content not found.");
        }

        await User.updateOne(
          { telegramId: userId.toString() },
          {
            $addToSet: { rejectedMovies: contentId },
            $pull: { savedMovies: contentId },
          }
        );

        const isAdmin = checkIsAdmin(ctx);
        const user = await User.findOne({ telegramId: userId.toString() });
        const isInWatchlist = user?.savedMovies?.includes(contentId);
        const keyboard = await generateInteractiveKeyboard(ctx, content, isInWatchlist, isAdmin, "not_me");

        await ctx.answerCbQuery("👎 We won’t suggest this one again.");
        const preservedRows = preservePaginationRows(ctx);
        await ctx.telegram.editMessageReplyMarkup(chatId, messageId, null, { inline_keyboard: [...preservedRows, ...keyboard] });
      } else if (callbackData.startsWith("add_episode_")) {
        const seriesId = callbackData.replace("add_episode_", "");
        // Re-fetch fresh from DB to get accurate episode counts after any deletes
        const series = await Series.findById(seriesId);
        if (!series) {
          return ctx.answerCbQuery("Series not found.");
        }

        const sortedSeasons = [...series.series].sort((a, b) => parseInt(a.seasonNumber) - parseInt(b.seasonNumber));
        const lastSeason = sortedSeasons[sortedSeasons.length - 1];
        const seasonNumber = lastSeason?.seasonNumber || "1";

        // Sort episodes by number to reliably get the last one
        const sortedEpisodes = lastSeason?.episodes
          ? [...lastSeason.episodes].sort((a, b) => parseInt(a.episodeNumber) - parseInt(b.episodeNumber))
          : [];
        const nextEpisodeNumber = sortedEpisodes.length > 0
          ? String(parseInt(sortedEpisodes[sortedEpisodes.length - 1].episodeNumber) + 1)
          : "1";

        ctx.session.step = "series_update_add_episode";
        ctx.session.targetContentId = seriesId;
        ctx.session.isSeriesUpdate = true;
        ctx.session.seriesUpdateSeason = seasonNumber;
        ctx.session.seriesUpdateEpisodeNumber = nextEpisodeNumber;

        await ctx.answerCbQuery("Ready to add a new episode.");
        await ctx.reply(`📹 Send the video for Season ${seasonNumber}, Episode ${nextEpisodeNumber}.`);
      } else if (callbackData.startsWith("manage_episodes_")) {
        const seriesId = callbackData.replace("manage_episodes_", "");
        const series = await getContentById(seriesId);
        if (!(series instanceof Series)) {
          return ctx.answerCbQuery("Series not found.");
        }

        await ctx.answerCbQuery("Select an episode to delete.");
        const rows = [];

        series.series
          .sort((a, b) => parseInt(a.seasonNumber) - parseInt(b.seasonNumber))
          .forEach((season) => {
            season.episodes
              .sort((a, b) => parseInt(a.episodeNumber) - parseInt(b.episodeNumber))
              .forEach((episode) => {
                rows.push([
                  {
                    text: `S${season.seasonNumber}E${episode.episodeNumber}`,
                    callback_data: `delete_episode_${seriesId}_${season.seasonNumber}_${episode.episodeNumber}`,
                  },
                ]);
              });
          });

        rows.push([
          { text: "↩️ Back", callback_data: `leave_film_${seriesId}` },
        ]);

        await ctx.reply(`Manage episodes for <b>${series.name}</b>:`, {
          parse_mode: "HTML",
          reply_markup: { inline_keyboard: rows },
        });
      } else if (callbackData.startsWith("delete_episode_")) {
        // Format: delete_episode_SERIESID_SEASON_EPISODE
        // Note: seriesId itself may contain underscores so we parse from the end
        const suffix = callbackData.replace("delete_episode_", "");
        const parts = suffix.split("_");
        // Last two parts are season and episode numbers
        const episodeNumber = parts.pop();
        const seasonNumber = parts.pop();
        const seriesId = parts.join("_");

        // Re-fetch fresh from DB
        const series = await Series.findById(seriesId);
        if (!series) {
          return ctx.answerCbQuery("Series not found.");
        }

        const season = series.series.find((s) => s.seasonNumber === seasonNumber);
        if (!season) {
          return ctx.answerCbQuery("Season not found.");
        }

        // Remove the episode and re-number remaining episodes consecutively from 1
        season.episodes = season.episodes
          .filter((episode) => episode.episodeNumber !== episodeNumber)
          .sort((a, b) => parseInt(a.episodeNumber) - parseInt(b.episodeNumber))
          .map((episode, index) => ({
            ...episode._doc,
            episodeNumber: String(index + 1),
          }));

        await series.save();
        await ctx.answerCbQuery(`✅ Deleted Season ${seasonNumber}, Episode ${episodeNumber}.`);

        // Show updated episode list
        const remainingCount = season.episodes.length;
        const nextNum = remainingCount > 0 ? remainingCount + 1 : 1;
        await ctx.reply(
          `🗑 Episode ${episodeNumber} removed from Season ${seasonNumber}.\n` +
          `📊 Remaining episodes: ${remainingCount}\n` +
          `➕ Next episode to add will be: Episode ${nextNum}`,
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: "➕ Add Next Episode", callback_data: `add_episode_${seriesId}` }],
                [{ text: "🗂 Manage Episodes", callback_data: `manage_episodes_${seriesId}` }],
              ]
            }
          }
        );
      } else if (callbackData === "series_update_done") {
        delete ctx.session.seriesUpdateSeason;
        delete ctx.session.seriesUpdateEpisodeNumber;
        delete ctx.session.targetContentId;
        delete ctx.session.isSeriesUpdate;
        delete ctx.session.step;
        await ctx.answerCbQuery("Series update completed.");
        await ctx.reply("Series update session finished. You can continue with other updates or save changes.");
      } else if (callbackData === "trending_list") {
        const trending = await getWeeklyTrendingItems({ limit: 3, days: 7 });
        if (trending.length === 0) {
          return ctx.answerCbQuery("No trending content found for this week.");
        }

        let message = "<b>🔥 TRENDING THIS WEEK</b>\n\n";
        const keyboard = [];

        trending.forEach((item, index) => {
          const icon = item.type === "movie" ? "🎥" : "🎬";
          message += `${index + 1}. ${icon} <b>${item.data.name}</b> (${item.count} views)\n`;
          keyboard.push([{ text: `${icon} Watch ${item.data.name}`, url: `https://t.me/${process.env.BOT_USERNAME}?start=${item.data._id}` }]);
        });

        message += "\n<i>These are the most engaged picks from this week. 🍿</i>";

        await ctx.reply(message, {
          parse_mode: "HTML",
          reply_markup: { inline_keyboard: keyboard }
        });
        return ctx.answerCbQuery();
      } else if (callbackData.startsWith("request_")) {
        const query = callbackData.replace("request_", "");
        await UserSubmission.create({ userId, name: ctx.from.first_name, request: query, timestamp: new Date() });
        await ctx.answerCbQuery(`✅ Your request for "${query}" has been submitted successfully!`);
        const userLink = `<a href='tg://user?id=${ctx.from.id}'>${ctx.from.first_name}</a>`;
        const usernameDisplay = ctx.from.username ? ` (@${ctx.from.username})` : "";
        const adminMessage = `
🎥 <b>New Movie/Series Request</b>
▪️ <b>Requested Item:</b> ${query}
▪️ <b>From User:</b> ${userLink}${usernameDisplay}
▪️ <b>User ID:</b> <code>${ctx.from.id}</code>
        `;
        await ctx.telegram.sendMessage(process.env.ADMIN_ID, adminMessage, { parse_mode: "HTML" });
      } else if (callbackData.startsWith("show_")) {
        // Format: show_<userId>_<page>_<sort>
        const parts = callbackData.split("_");
        const userIdToQuery = parts[1];
        const pageNum = parseInt(parts[2]);
        const sortType = parts[3] || "new";

        if (!userIdToQuery || isNaN(pageNum)) {
          return ctx.answerCbQuery("Noto'g'ri so'rov.");
        }

        if (!checkIsAdmin(ctx)) {
          return ctx.answerCbQuery("Sizda bu amalni bajarish uchun ruxsat yo'q.", { show_alert: true });
        }

        const query = { accessedBy: userIdToQuery };
        const showHeader = (moviesCount, seriesCount) =>
          `<b>Foydalanuvchi (ID: ${userIdToQuery}) ko'rgan kontent</b>\nFilmlar: ${moviesCount} | Seriallar: ${seriesCount}\n\n`;

        await handlePagination(ctx, bot, pageNum, Movie, Series, 10, query, `show_${userIdToQuery}_`, showHeader, sortType);

      } else if (callbackData.startsWith("page_")) {
        // Format: page_<page>_<sort>
        const parts = callbackData.split("_");
        const pageNum = parseInt(parts[1]);
        const sortType = parts[2] || "new";
        if (!isNaN(pageNum)) {
          await handlePagination(ctx, bot, pageNum, Movie, Series, 10, {}, "page_", generateHeader, sortType);
        } else {
          await ctx.answerCbQuery();
        }
      } else if (callbackData.startsWith("watch_list_")) {
        // Format: watch_list_<page>_<sort>
        const parts = callbackData.split("_");
        const pageNum = parseInt(parts[2]);
        const sortType = parts[3] || "new";
        if (isNaN(pageNum)) {
           return ctx.answerCbQuery();
        }
        const user = await User.findOne({ telegramId: userId.toString() });
        if (!user || !user.savedMovies || user.savedMovies.length === 0) {
           return ctx.answerCbQuery("Sizda saqlangan kontent yo'q.", { show_alert: true });
        }
        const query = { _id: { $in: user.savedMovies } };
        await handlePagination(ctx, bot, pageNum, Movie, Series, 10, query, "watch_list_", generateHeader, sortType);

      } else if (callbackData.startsWith("delete_")) {
        const contentId = callbackData.split("delete_")[1];
        if (!checkIsAdmin(ctx)) {
          return ctx.answerCbQuery("You do not have permission to delete.", { show_alert: true });
        }

        let content = await Movie.findById(contentId);
        if (!content) {
          content = await Series.findById(contentId);
        }

        if (!content) {
          return ctx.answerCbQuery("Content not found.", { show_alert: true });
        }

        ctx.session.step = `awaitingDelete_${contentId}`;
        await ctx.answerCbQuery(`You are about to delete: ${content.name}`);
        await ctx.reply(
          `Please enter "<code>sudo delete ${content.name}</code>" to confirm deletion.\nTo cancel the process, type <code>CANCEL</code>`,
          { parse_mode: "HTML" }
        );
      } else if (callbackData.startsWith("update_")) {
        await ctx.answerCbQuery();
        const contentId = callbackData.split("update_")[1];
        if (!checkIsAdmin(ctx)) {
          return ctx.answerCbQuery("You do not have permission to update.", { show_alert: true });
        }

        const content = await getContentById(contentId);
        const isSeries = content instanceof Series;

        ctx.session.step = "name_input";
        ctx.session.targetContentId = contentId;
        ctx.session.isSeriesUpdate = isSeries;

        ctx.session.updateFields = {
           name: content.name,
           description: content.caption,
           movieUrl: isSeries ? null : content.movieUrl,
           teaser: content.teaser,
           keywords: content.keywords,
           fileType: content.fileType,
           size: content.size,
           duration: content.duration
        };

        await sendUpdateMessage(ctx, "Please choose an option for the name or enter a new name:", contentId, "name", isSeries);
      } else if (callbackData.startsWith("leave_name_")) {
        const contentId = callbackData.replace("leave_name_", "");
        ctx.session.targetContentId = ctx.session.targetContentId || contentId;
        await ctx.answerCbQuery();
        ctx.session.step = "description_input";
        await sendUpdateMessage(ctx, "Please choose an option for the description or enter a new description:", ctx.session.targetContentId, "description", ctx.session.isSeriesUpdate);
      } else if (callbackData.startsWith("leave_description_")) {
        const contentId = callbackData.replace("leave_description_", "");
        ctx.session.targetContentId = ctx.session.targetContentId || contentId;
        await ctx.answerCbQuery();
        ctx.session.step = "keywords_input";
        await sendUpdateMessage(ctx, "Please choose an option for the keywords or send new keywords to update:", ctx.session.targetContentId, "keywords", ctx.session.isSeriesUpdate);
      } else if (callbackData.startsWith("leave_film_")) {
        const contentId = callbackData.replace("leave_film_", "");
        ctx.session.targetContentId = ctx.session.targetContentId || contentId;
        await ctx.answerCbQuery();
        ctx.session.step = "keywords_input";
        await sendUpdateMessage(ctx, "Please choose an option for the keywords or send new keywords to update:", ctx.session.targetContentId, "keywords", ctx.session.isSeriesUpdate);
      } else if (callbackData.startsWith("leave_teaser_")) {
        const contentId = callbackData.replace("leave_teaser_", "");
        ctx.session.targetContentId = ctx.session.targetContentId || contentId;
        await ctx.answerCbQuery();
        ctx.session.step = "keywords_input";
        await sendUpdateMessage(ctx, "Please choose an option for the keywords or send new keywords to update:", ctx.session.targetContentId, "keywords", ctx.session.isSeriesUpdate);
      } else if (callbackData.startsWith("leave_keywords_")) {
        const contentId = callbackData.replace("leave_keywords_", "");
        ctx.session.targetContentId = ctx.session.targetContentId || contentId;
        await ctx.answerCbQuery();
        delete ctx.session.step;
        await sendUpdateMessage(ctx, "Update complete! Press to save changes:", ctx.session.targetContentId, "save", ctx.session.isSeriesUpdate);
      } else if (callbackData.startsWith("save_later_")) {
        const movieId = callbackData.split("save_later_")[1];
        const movie = await findContentById(Movie, Series, movieId);
        if (!movie) {
          return ctx.answerCbQuery("Movie not found.");
        }

        const user = await User.findOne({ telegramId: userId });
        if (!user) {
          return ctx.answerCbQuery("User not found.");
        }

        user.savedMovies = user.savedMovies || [];
        if (!user.savedMovies.includes(movieId)) {
          user.savedMovies.push(movieId);
          await user.save();
          await ctx.answerCbQuery("Movie saved for later viewing.");
          await ctx.telegram.editMessageReplyMarkup(chatId, messageId, null, getWatchlistToggleButton(movieId, true));
        } else {
          await ctx.answerCbQuery("This movie is already saved.");
        }
      } else if (callbackData.startsWith("remove_later_")) {
        const movieId = callbackData.replace("remove_later_", "");
        const user = await User.findOne({ telegramId: userId });

        if (!user) {
          return ctx.answerCbQuery("User not found.");
        }

        if (user.savedMovies && user.savedMovies.includes(movieId)) {
          await User.updateOne({ telegramId: userId }, { $pull: { savedMovies: movieId } });
          await ctx.answerCbQuery("Removed from Watch List!");
          await ctx.telegram.editMessageReplyMarkup(chatId, messageId, null, getWatchlistToggleButton(movieId, false));
        } else {
          await ctx.answerCbQuery("This movie is not in your watchlist.");
        }
      } else if (callbackData.startsWith("save_")) {
        await ctx.answerCbQuery();
        const contentId = callbackData.split("save_")[1];
        const content = await getContentById(contentId);
        const fields = ctx.session.updateFields || {};

        content.name = fields.name;
        content.caption = fields.description;
        content.teaser = fields.teaser || content.teaser;
        content.keywords = fields.keywords || content.keywords;

        if (!(content instanceof Series)) {
          content.movieUrl = fields.movieUrl || content.movieUrl;
          content.fileType = fields.fileType || content.fileType;
          content.size = fields.size || content.size;
          content.duration = fields.duration || content.duration;
        }
        
        await content.save();
        await ctx.reply(`${content instanceof Series ? "Series" : "Movie"} "${content.name}" updated successfully!`, {
          parse_mode: "HTML",
          reply_markup: { remove_keyboard: true },
        });
        delete ctx.session.step;
        delete ctx.session.updateFields;
        delete ctx.session.targetContentId;
        delete ctx.session.isSeriesUpdate;
      }
    } catch (error) {
      console.error("Error handling callback query:", error);
      await adminNotifier(bot, error, ctx, "Callback query handling error");
      if (ctx.chat) {
        await ctx.reply("An error occurred while processing your request.");
      } else {
        await ctx.answerCbQuery("An error occurred while processing your request.");
      }
    }
  });
}

