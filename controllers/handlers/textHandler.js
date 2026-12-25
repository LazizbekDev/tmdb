import { lastSearch } from "#utilities/searchState.js";
import UserSubmission from "#model/FilmRequest.js";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import Feedback from "#model/Feedback.js";
import { adminNotifier } from "#utilities/admin_notifier.js";
import { recordSearchMiss } from "#utilities/stats/demand.js";
import { cleanText, handlePagination, buildGenreRegex } from "#utilities/utilities.js";
import toAdmin from "#controllers/feedback/toAdmin.js";
import saveSeries from "#controllers/series/saveSeries.js";
import saveNewSeason from "#controllers/series/seasons/saveSeason.js";
import { sendUpdateMessage } from "#utilities/updateFilm.js";
import { getAiSuggestions, generateMediaInfoWithAI } from "#utilities/aiSearch.js";

export async function handleTextInput(ctx, bot) {
  const userId = ctx.from.id;
  const messageText = ctx.message.text;
  // const isAdmin = ctx.from.username?.toLowerCase() === process.env.ADMIN?.toLowerCase();
  const step = ctx.session?.step;

  try {
    console.log(`Step: ${step}, Message: ${messageText}`);
    
    if (messageText === "/endchat") {
      delete ctx.session.step;
      return ctx.reply("❌ Chat session closed.");
    }

    if (messageText.startsWith("/reply ")) {
      const parts = messageText.split(" ");
      if (parts.length < 3) {return ctx.reply("Usage: /reply USER_ID message");}
      const targetId = parts[1];
      const replyMsg = parts.slice(2).join(" ");
      try {
        await bot.telegram.sendMessage(targetId, `💬 <b>Admin Message:</b>\n\n${replyMsg}`, { parse_mode: "HTML" });
        return ctx.reply(`✅ Message sent to user ${targetId}`);
      } catch (err) {
        return ctx.reply(`❌ Failed to send message: ${err.message}`);
      }
    }

    if (step && step.startsWith("chatting_with_")) {
      const targetId = step.replace("chatting_with_", "");
      try {
        if (targetId === "admin") {
          await Feedback.create({ userId, username: ctx.from.username, message: messageText });
          const userLink = `<a href='tg://user?id=${userId}'>${ctx.from.first_name}</a>`;
          const usernameDisplay = ctx.from.username ? ` (@${ctx.from.username})` : "";
          await bot.telegram.sendMessage(process.env.ADMIN_ID, `💬 <b>Message from</b> ${userLink}${usernameDisplay}:\n\n${messageText}`, {
            parse_mode: "HTML",
            reply_markup: {
              inline_keyboard: [[{ text: "💬 Reply", callback_data: `chat_with_${userId}` }]]
            }
          });
          return ctx.reply("✅ Your message has been sent to the admin.");
        } else {
          await bot.telegram.sendMessage(targetId, `💬 <b>Admin Message:</b>\n\n${messageText}`, { parse_mode: "HTML" });
          await Feedback.updateMany({ userId: Number(targetId), replied: false }, { $set: { replied: true } });
          return ctx.reply("✅ Message sent.");
        }
      } catch (err) {
        console.error("Chat error:", err);
        return ctx.reply("❌ Failed to send message. The user might have blocked the bot.");
      }
    }

    if (step && step.startsWith("awaitingDelete_")) {
      const movieId = step.split("_")[1];
      if (messageText === "CANCEL") {
        delete ctx.session.step;
        return ctx.reply("Deletion cancelled.", { reply_markup: { remove_keyboard: true } });
      }

      let item = await Movie.findById(movieId);
      let isMovie = true;
      if (!item) {
        item = await Series.findById(movieId);
        isMovie = false;
      }

      if (!item) {
        delete ctx.session.step;
        return ctx.reply("Content not found.", { reply_markup: { remove_keyboard: true } });
      }

      if (messageText === `sudo delete ${item.name}`) {
         if (isMovie) {
           const { unlinkMovie } = await import("#utilities/movieLinks.js");
           await unlinkMovie(movieId);
           await Movie.findByIdAndDelete(movieId);
         } else {
           await Series.findByIdAndDelete(movieId);
         }
         delete ctx.session.step;
         return ctx.reply(`"<b>${item.name}</b>" has been successfully deleted.`, { parse_mode: "HTML", reply_markup: { remove_keyboard: true } });
      } else {
         return ctx.reply(`Incorrect confirmation text.\nPlease enter "<code>sudo delete ${item.name}</code>" to confirm or type <code>CANCEL</code> to abort.`, { parse_mode: "HTML" });
      }
    }

    switch (step) {
      // --- AI Movie Flow ---
      case "ai_movie_name": {
        await ctx.reply("Generating movie details with AI... Please wait ⏳");
        const aiInfo = await generateMediaInfoWithAI(messageText, false);
        if (!aiInfo) {
          return ctx.reply("Failed to generate AI info. Please try again or use manual add.");
        }
        ctx.session.movieData.name = aiInfo.name;
        ctx.session.movieData.caption = aiInfo.caption;
        ctx.session.movieData.keywords = aiInfo.keywords;
        
        await ctx.reply(`AI generated details:\n\nName: ${aiInfo.name}\nCaption: ${aiInfo.caption}\nKeywords: ${aiInfo.keywords.join(", ")}`);
        const { askChannelSchedule } = await import("#utilities/channelSchedule.js");
        await askChannelSchedule(ctx, "ai_movie");
        break;
      }

      // --- Manual Movie Flow ---
      case "manual_movie_name":
        if (!ctx.session.movieData) {ctx.session.movieData = {};}
        ctx.session.movieData.name = messageText;
        ctx.session.step = "manual_movie_caption";
        await ctx.reply("Name received. Please send the description/caption.", {
          reply_markup: { inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add" }]] }
        });
        break;
      case "manual_movie_caption":
        ctx.session.movieData.caption = messageText;
        ctx.session.step = "manual_movie_keywords";
        await ctx.reply("Caption received. Please send the keywords (comma separated).", {
          reply_markup: { inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add" }]] }
        });
        break;
      case "manual_movie_keywords":
        ctx.session.movieData.keywords = messageText.split(",").map(k => k.trim());
        ctx.session.step = "manual_movie_video";
        await ctx.reply("Keywords received. Please send the main video file.", {
          reply_markup: { inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add" }]] }
        });
        break;

      // --- AI Series Flow ---
      case "ai_series_name": {
        await ctx.reply("Generating series details with AI... Please wait ⏳");
        const aiSeriesInfo = await generateMediaInfoWithAI(messageText, true);
        if (!aiSeriesInfo) {
          return ctx.reply("Failed to generate AI info. Please try again or use manual add.");
        }
        if (!ctx.session.seriesData) {ctx.session.seriesData = {};}
        ctx.session.seriesData.name = aiSeriesInfo.name;
        ctx.session.seriesData.caption = aiSeriesInfo.caption;
        ctx.session.seriesData.keywords = aiSeriesInfo.keywords;
        ctx.session.step = "ai_series_teaser";
        await ctx.reply(`AI generated details:\n\nName: ${aiSeriesInfo.name}\nCaption: ${aiSeriesInfo.caption}\nKeywords: ${aiSeriesInfo.keywords.join(", ")}\n\nPlease send the teaser video.`, {
          reply_markup: {
            inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add" }]]
          }
        });
        break;
      }

      // --- Manual Series Flow ---
      case "manual_series_name":
        if (!ctx.session.seriesData) {ctx.session.seriesData = {};}
        ctx.session.seriesData.name = messageText;
        ctx.session.step = "manual_series_caption";
        await ctx.reply("Name received. Please send the description/caption.", {
          reply_markup: { inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add" }]] }
        });
        break;
      case "manual_series_caption":
        ctx.session.seriesData.caption = messageText;
        ctx.session.step = "manual_series_keywords";
        await ctx.reply("Caption received. Please send the keywords (comma separated).", {
          reply_markup: { inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add" }]] }
        });
        break;
      case "manual_series_keywords":
        ctx.session.seriesData.keywords = messageText.split(",").map(k => k.trim());
        ctx.session.step = "manual_series_teaser";
        await ctx.reply("Keywords received. Please send the teaser video.", {
          reply_markup: {
            inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add" }]]
          }
        });
        break;

      case "schedule_channel_post":
      case "schedule_custom_time": {
        const { parseScheduleInput, formatPublishAt } = await import("#utilities/scheduleParse.js");
        const { runPendingSave } = await import("#utilities/channelSchedule.js");
        const when = parseScheduleInput(messageText);
        if (!when) {
          await ctx.reply(
            "Vaqt formati noto‘g‘ri. Qayta yozing.\nNamuna: <code>18:00</code>, <code>ertaga 18:00</code>, <code>18.08 18:00</code>",
            { parse_mode: "HTML" }
          );
          break;
        }
        if (when.getTime() <= Date.now()) {
          await ctx.reply("Vaqt kelajakda bo‘lishi kerak. Qayta yozing.");
          break;
        }
        await ctx.reply(`✅ Rejalashtirildi: <b>${formatPublishAt(when)}</b>`, { parse_mode: "HTML" });
        await runPendingSave(ctx, when);
        break;
      }

      case "link_movie_search": {
        const currentId = ctx.session.linkMovieId;
        if (!currentId) {
          delete ctx.session.step;
          await ctx.reply("Bog‘lash sessiyasi tugagan.");
          break;
        }
        const { searchMoviesForLink } = await import("#utilities/movieLinks.js");
        const results = await searchMoviesForLink(messageText, currentId);
        if (results.length === 0) {
          await ctx.reply("Film topilmadi. Boshqa nom yozing yoki /start bosing.");
          break;
        }
        await ctx.reply("Oldingi qismni tanlang:", {
          reply_markup: {
            inline_keyboard: [
              ...results.map((m) => [{
                text: m.name,
                callback_data: `link_to_${currentId}_${m._id}`,
              }]),
              [{ text: "O'tkazib yuborish", callback_data: "link_skip" }],
            ],
          },
        });
        break;
      }

      // Old flows preserved
      case "awaitingSeriesForNewSeason":
      case "awaitingFeedback":
        await toAdmin(ctx);
        break;
      case "awaitingSeriesFiles":
        if (messageText === "Done") {
          await saveSeries(ctx, ctx.session, userId);
        }
        break;
      case "awaitingNewSeasonDetails":
        if (messageText === "Done") {
          await saveNewSeason(ctx, ctx.session, userId);
        }
        break;
      case "awaitingRequestName": {
        await UserSubmission.create({
          userId,
          name: ctx.from.first_name,
          request: messageText,
          timestamp: new Date(),
        });
        const userLink = `<a href='tg://user?id=${userId}'>${ctx.from.first_name}</a>`;
        const usernameDisplay = ctx.from.username ? ` (@${ctx.from.username})` : "";
        await ctx.telegram.sendMessage(
          process.env.ADMIN_ID,
          `👤 <b>Feedback from:</b> ${userLink}${usernameDisplay}\n\n📝 <i>${messageText}</i>\n\nℹ️ to reply: <code>/reply ${userId} Thanks for your feedback ☺️</code>`,
          { parse_mode: "HTML" }
        );
        delete ctx.session.step;
        await ctx.reply("Thank you! Your request has been submitted.");
        break;
      }
      case "name_input":
        ctx.session.updateFields = ctx.session.updateFields || {};
        ctx.session.updateFields.name = messageText;
        ctx.session.step = "description_input";
        await sendUpdateMessage(
          ctx,
          "Please choose an option for the description or enter a new description:",
          ctx.session.targetContentId,
          "description",
          ctx.session.isSeriesUpdate
        );
        break;
      case "description_input":
        ctx.session.updateFields = ctx.session.updateFields || {};
        ctx.session.updateFields.description = messageText;
        ctx.session.step = "keywords_input";
        await sendUpdateMessage(
          ctx,
          "Please choose an option for the keywords or enter new keywords:",
          ctx.session.targetContentId,
          "keywords",
          ctx.session.isSeriesUpdate
        );
        break;
      case "keywords_input":
        ctx.session.updateFields = ctx.session.updateFields || {};
        ctx.session.updateFields.keywords = messageText;
        delete ctx.session.step;
        await sendUpdateMessage(
          ctx,
          "Update complete! Press to save changes:",
          ctx.session.targetContentId,
          "save",
          ctx.session.isSeriesUpdate
        );
        break;
      default:
        // Kutilmaydi: sekin AI qidiruvi boshqa userlarni to'xtatib turmasin.
        // Session'ga faqat birinchi await'gacha yozadi, xatoni o'zi ushlaydi.
        searchAndReply(ctx, messageText, bot);
    }
  } catch (error) {
    console.error("🚨 Error handling text input:", error);
    await ctx.reply("Oops! Something went wrong while processing your input.");
    await adminNotifier(bot, error, ctx, "Text input handling error");
  }
}

async function searchAndReply(ctx, messageText, bot) {
  try {
    const page = 1;
    const limit = 10;
    const cleanedText = cleanText(messageText);
    ctx.session.query = cleanedText;

    const query = {
      $or: [
        { cleanedName: { $regex: cleanedText, $options: "i" } },
        { cleanedKeywords: { $regex: cleanedText, $options: "i" } },
      ],
    };

    const [hasMovie, hasSeries] = await Promise.all([
      Movie.exists(query),
      Series.exists(query),
    ]);

    // If direct matches are found → paginate results
    if (hasMovie || hasSeries) {
      lastSearch.set(ctx.from.id, query);
      await handlePagination(ctx, bot, page, Movie, Series, limit, query);
      return;
    }

    // No direct matches, try AI suggestions
    await ctx.reply("🔍 Searching with AI for better results...");
    const aiData = await getAiSuggestions(messageText);

    if (aiData && (aiData.titles.length > 0 || aiData.genres.length > 0)) {
      // 1. First try searching by titles suggested by AI
      const aiTitleQuery = {
        $or: aiData.titles.map(k => ({
          cleanedName: { $regex: cleanText(k), $options: "i" }
        }))
      };

      // bo'sh $or MongoDB'da xato beradi
      const [aiMovie, aiSeries] = aiData.titles.length
        ? await Promise.all([Movie.exists(aiTitleQuery), Series.exists(aiTitleQuery)])
        : [null, null];

      if (aiMovie || aiSeries) {
        await ctx.reply(`✨ We don't have exactly what you're looking for, but you might like these:`);
        lastSearch.set(ctx.from.id, aiTitleQuery);
        await handlePagination(ctx, bot, page, Movie, Series, limit, aiTitleQuery);
        return;
      }

      // AI ham shu nomdagi kinoni topmadi: demak katalogda yo'q
      recordSearchMiss(ctx.from.id, messageText);

      // 2. If no title matches, try searching by genres suggested by AI
      const genreRegex = buildGenreRegex(aiData.genres);
      if (genreRegex) {
        const aiGenreQuery = {
          cleanedKeywords: { $regex: genreRegex }
        };

        const [genreMovie, genreSeries] = await Promise.all([
          Movie.exists(aiGenreQuery),
          Series.exists(aiGenreQuery),
        ]);

        if (genreMovie || genreSeries) {
          await ctx.reply(`🎬 We couldn't find that specific movie, but here are some similar ones in the same genres:`);
          lastSearch.set(ctx.from.id, aiGenreQuery);
          await handlePagination(ctx, bot, page, Movie, Series, limit, aiGenreQuery);
          return;
        }
      }
    }

    await ctx.reply("😔 Nothing found even with AI. You can use /list to browse or send a request!");

  } catch (error) {
    console.error("🔍 Search error:", error);
    await ctx.reply("Something went wrong while searching. Try again later.");
    await adminNotifier(bot, error, ctx, "Search error");
  }
}
