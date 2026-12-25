import { lastSearch } from "#utilities/searchState.js";
import { sendUnlockReaction } from "#utilities/aiReaction.js";
import { allowContent } from "#utilities/dailyLimit.js";
import { confirmReferral } from "#utilities/referral.js";
import { sendReferralPage } from "#utilities/referralPage.js";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import User from "#model/User.js";
import { adminNotifier } from "#utilities/admin_notifier.js";
import { checkUserMembership } from "#controllers/start.js";
import add from "#controllers/add_new/main.js";
import { handlePagination, generateInteractiveKeyboard, checkIsAdmin } from "#utilities/utilities.js";
import { sendHardGate, sendSoftJoin } from "#utilities/messages/membershipMessage.js";
import { startMessage } from "#controllers/start.js";

export function handleActionButtons(bot) {
  bot.action("add", add);

  bot.action("ai_add_movie", async (ctx) => {
    await ctx.answerCbQuery("Adding a movie with AI.");
    await ctx.editMessageText("🤖 Please send the main video file (mp4, mkv, etc.) for the movie.", {
      reply_markup: {
        inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add" }]]
      }
    });
    ctx.session.step = "ai_movie_video";
  });

  bot.action("manual_add_movie", async (ctx) => {
    await ctx.answerCbQuery("Adding a movie manually.");
    await ctx.editMessageText("✍️ Please send the Name of the movie.", {
      reply_markup: {
        inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add" }]]
      }
    });
    ctx.session.step = "manual_movie_name";
  });

  bot.action("ai_add_series", async (ctx) => {
    await ctx.answerCbQuery("Adding a series with AI.");
    await ctx.editMessageText("🤖 Please send the Name of the series.", {
      reply_markup: {
        inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add" }]]
      }
    });
    ctx.session.step = "ai_series_name";
  });

  bot.action("manual_add_series", async (ctx) => {
    await ctx.answerCbQuery("Adding a series manually.");
    await ctx.editMessageText("✍️ Please send the Name of the series.", {
      reply_markup: {
        inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add" }]]
      }
    });
    ctx.session.step = "manual_series_name";
  });

  bot.action("cancel_add", async (ctx) => {
    await ctx.answerCbQuery("Action cancelled.");
    delete ctx.session.step;
    delete ctx.session.movieData;
    delete ctx.session.seriesData;
    delete ctx.session.pendingSaveType;
    delete ctx.session.linkMovieId;
    await ctx.editMessageText("❌ Action cancelled successfully.");
  });

  bot.action("skip_teaser_movie", async (ctx) => {
    // Teaser skipped for AI movie
    await ctx.answerCbQuery("Teaser skipped.");
    await ctx.editMessageText("Teaser skipped. Now, please send the Movie Name so AI can generate the details.");
    ctx.session.step = "ai_movie_name";
  });

  bot.action("skip_teaser_manual_movie", async (ctx) => {
    await ctx.answerCbQuery("Teaser skipped.");
    const { askChannelSchedule } = await import("#utilities/channelSchedule.js");
    await askChannelSchedule(ctx, "manual_movie");
  });



  bot.action("done_series", async (ctx) => {
    await ctx.answerCbQuery("Series episodes done.");
    const { askChannelSchedule } = await import("#utilities/channelSchedule.js");
    await askChannelSchedule(ctx, "series");
  });

  bot.action("next_season_add", async (ctx) => {
    await ctx.answerCbQuery("Next season.");
    if (ctx.session.seriesData) {
      ctx.session.seriesData.currentSeasonIndex += 1;
      ctx.session.seriesData.currentEpisodeNumber = 1;
      const nextSeasonNum = ctx.session.seriesData.currentSeasonIndex + 1;
      
      ctx.session.seriesData.seasons.push({
        seasonNumber: String(nextSeasonNum),
        episodes: []
      });
      
      await ctx.editMessageText(`Ready for Season ${nextSeasonNum}. Please send the video for Season ${nextSeasonNum}, Episode 1.`);
    }
  });


  bot.action(/list_page_(\d+)_(\w+)/, async (ctx) => {
    const page = parseInt(ctx.match[1], 10);
    const sortType = ctx.match[2] || "new";
    await handlePagination(ctx, bot, page, Movie, Series, 10, {}, "list_page_", null, sortType);
  });

  bot.action(/search_list_(\d+)_(\w+)/, async (ctx) => {
    try {
      await ctx.answerCbQuery("Searching...");
      const page = parseInt(ctx.match[1], 10);
      const sortType = ctx.match[2] || "new";
      const cleanedText = ctx.session.query;
      const query = lastSearch.get(ctx.from.id) || (cleanedText && {
        $or: [
          { cleanedName: { $regex: cleanedText, $options: "i" } },
          { cleanedKeywords: { $regex: cleanedText, $options: "i" } },
        ],
      });

      if (!query) {
        await ctx.reply(
          "Search term not found in session. Please try again."
        );
        return;
      }

      await handlePagination(
        ctx,
        bot,
        page,
        Movie,
        Series,
        10,
        query,
        "search_list_",
        null,
        sortType
      );
    } catch (error) {
      console.error("🔍 Search list error:", error);
      await ctx.reply("Something went wrong while processing your search.");
      await adminNotifier(bot, error, ctx, "Search list error");
    }
  });

  bot.action("send_movie_request", async (ctx) => {
    try {
      await ctx.answerCbQuery("We will post it to channel");
      await ctx.reply("Send name of the film name that you want to watch");
      ctx.session.step = "awaitingRequestName";
    } catch (error) {
      console.error("Error in send_movie_request action:", error);
      await ctx.reply(
        "An error occurred while processing your request. Please try again."
      );
      await adminNotifier(bot, error, ctx, "Send movie request error");
    }
  });

  bot.action("add_series", async (ctx) => {
    // Keep it just in case someone clicks an old button
    await ctx.answerCbQuery("Use the new menu.");
  });

  bot.action("add_season", async (ctx) => {
    await ctx.reply(
      "Please provide the series name for which you want to add a new season."
    );
    ctx.session.step = "awaitingSeriesForNewSeason";
  });

  bot.action("check_membership", async (ctx) => {
    try {
      const userId = ctx.from.id;
      const isMember = await checkUserMembership(userId);

      if (isMember) {
        await User.findOneAndUpdate(
          { telegramId: userId },
          { $set: { isSubscribed: true } },
          { new: true }
        );

        await confirmReferral(ctx.telegram, userId);
        await ctx.answerCbQuery("Verified.");
        try {
          await ctx.editMessageText(
            "<b>Access unlocked</b>\n\nYou're verified. Welcome to the full archive.",
            { parse_mode: "HTML" }
          );
        } catch {
          // Original message may not be editable text
        }

        return startMessage(ctx);
      }

      await ctx.answerCbQuery("Please join the channel and try again!", {
        show_alert: true,
      });
    } catch (error) {
      console.error("Error checking membership:", error);
      await ctx.reply(
        "An error occurred while checking your membership status. Please try again."
      );
      await adminNotifier(bot, error, ctx, "Membership check error");
    }
  });

  bot.action(/admin_user_list_(\d+)/, async (ctx) => {
    const page = parseInt(ctx.match[1], 10);
    const { handleUserList } = await import("#utilities/userList.js");
    await handleUserList(ctx, bot, page);
  });

  bot.action(/^admin_block_(.+)$/, async (ctx) => {
    if (!checkIsAdmin(ctx)) {
      return ctx.answerCbQuery("No permission.", { show_alert: true });
    }
    const targetId = ctx.match[1];
    if (String(targetId) === String(process.env.ADMIN_ID)) {
      return ctx.answerCbQuery("Cannot block admin.", { show_alert: true });
    }
    const { setUserBlocked } = await import("#utilities/adminUserSearch.js");
    const { refreshUserCardMessage } = await import("#utilities/userList.js");
    const user = await setUserBlocked(targetId, true);
    if (!user) {
      return ctx.answerCbQuery("User not found.", { show_alert: true });
    }
    await ctx.answerCbQuery("User blocked.");
    const refreshed = await refreshUserCardMessage(ctx, user);
    if (!refreshed) {
      const { formatUserCard, userActionKeyboard } = await import("#utilities/adminUserSearch.js");
      await ctx.reply(formatUserCard(user), {
        parse_mode: "HTML",
        reply_markup: userActionKeyboard(user),
      });
    }
    try {
      await bot.telegram.sendMessage(
        targetId,
        "<b>Access restricted</b>\n\nYour access to this bot has been restricted.",
        { parse_mode: "HTML" }
      );
    } catch {
      // User may have blocked the bot
    }
  });

  bot.action(/^admin_unblock_(.+)$/, async (ctx) => {
    if (!checkIsAdmin(ctx)) {
      return ctx.answerCbQuery("No permission.", { show_alert: true });
    }
    const { setUserBlocked } = await import("#utilities/adminUserSearch.js");
    const { refreshUserCardMessage } = await import("#utilities/userList.js");
    const user = await setUserBlocked(ctx.match[1], false);
    if (!user) {
      return ctx.answerCbQuery("User not found.", { show_alert: true });
    }
    await ctx.answerCbQuery("User unblocked.");
    const refreshed = await refreshUserCardMessage(ctx, user);
    if (!refreshed) {
      const { formatUserCard, userActionKeyboard } = await import("#utilities/adminUserSearch.js");
      await ctx.reply(formatUserCard(user), {
        parse_mode: "HTML",
        reply_markup: userActionKeyboard(user),
      });
    }
  });

  bot.action(/chat_with_(.+)/, async (ctx) => {
    const targetUserId = ctx.match[1];
    ctx.session.step = `chatting_with_${targetUserId}`;
    await ctx.answerCbQuery(`Chat started with ${targetUserId}`);
    // ctx.reply inline xabarda ishlamaydi (chat yo'q)
    await ctx.telegram.sendMessage(ctx.chat?.id ?? ctx.from.id, `💬 <b>Chat Mode Enabled</b>\n\nAny message you send now will be forwarded to the user (ID: <code>${targetUserId}</code>).\n\nType <code>/endchat</code> to exit.`, {
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [[{ text: "❌ End Chat", callback_data: "end_chat" }]]
      }
    });
  });

  bot.action("referral_info", async (ctx) => {
    await ctx.answerCbQuery();
    await sendReferralPage(ctx);
  });

  bot.action("close_user_list", async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.deleteMessage();
  });

  bot.action("end_chat", async (ctx) => {
    delete ctx.session.step;
    await ctx.answerCbQuery("Chat ended.");
    await ctx.reply("❌ Chat session closed.");
  });

  bot.action("feedback", async (ctx) => {
    try {
      ctx.session.step = "chatting_with_admin";
      await ctx.answerCbQuery("Support chat started.");
      await ctx.reply("💬 <b>Admin Support Chat</b>\n\nYou can now send messages directly to our admin team. We will get back to you as soon as possible!\n\nType <code>/endchat</code> to exit.", {
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [[{ text: "❌ End Chat", callback_data: "end_chat" }]]
        }
      });
    } catch (error) {
      console.error("Error in feedback action:", error);
      await ctx.reply(
        "An error occurred while processing your feedback. Please try again."
      );
      await adminNotifier(bot, error, ctx, "Feedback action error");
    }
  });

  bot.action(/^schedule_(now|tomorrow|custom)$/, async (ctx) => {
    const { handleScheduleCallback } = await import("#utilities/channelSchedule.js");
    await handleScheduleCallback(ctx, ctx.match[0]);
  });

  bot.action("link_skip", async (ctx) => {
    delete ctx.session.step;
    delete ctx.session.linkMovieId;
    await ctx.answerCbQuery("Bog‘lash o‘tkazib yuborildi.");
    try {
      await ctx.editMessageReplyMarkup({ inline_keyboard: [] });
    } catch {
      // ignore
    }
  });

  bot.action(/^link_ask_([a-f0-9]{24})$/, async (ctx) => {
    if (!checkIsAdmin(ctx)) {
      return ctx.answerCbQuery("Ruxsat yo‘q.", { show_alert: true });
    }
    ctx.session.step = "link_movie_search";
    ctx.session.linkMovieId = ctx.match[1];
    await ctx.answerCbQuery();
    await ctx.reply("Oldingi qism nomini yozing (masalan: Spider-Man).");
  });

  bot.action(/^link_to_([a-f0-9]{24})_([a-f0-9]{24})$/, async (ctx) => {
    if (!checkIsAdmin(ctx)) {
      return ctx.answerCbQuery("Ruxsat yo‘q.", { show_alert: true });
    }
    const currentId = ctx.match[1];
    const targetId = ctx.match[2];
    try {
      const { linkMovies } = await import("#utilities/movieLinks.js");
      const { prev, next } = await linkMovies(targetId, currentId);
      delete ctx.session.step;
      delete ctx.session.linkMovieId;
      await ctx.answerCbQuery("Bog‘landi.");
      await ctx.editMessageText(
        `🔗 <b>${prev.name}</b> → <b>${next.name}</b>\n\nUser keyingi/oldingi qismga o‘ta oladi.`,
        { parse_mode: "HTML" }
      );
    } catch (error) {
      console.error("Error linking movies:", error);
      await ctx.answerCbQuery(error.message || "Bog‘lashda xato.", { show_alert: true });
    }
  });

  bot.action(/^unlink_movie_([a-f0-9]{24})$/, async (ctx) => {
    if (!checkIsAdmin(ctx)) {
      return ctx.answerCbQuery("Ruxsat yo‘q.", { show_alert: true });
    }
    try {
      const { unlinkMovie } = await import("#utilities/movieLinks.js");
      const movie = await unlinkMovie(ctx.match[1]);
      await ctx.answerCbQuery("Bog‘lanish uzildi.");
      await ctx.reply(movie ? `Unlinked: <b>${movie.name}</b>` : "Movie not found.", { parse_mode: "HTML" });
    } catch (error) {
      console.error("Error unlinking movie:", error);
      await ctx.answerCbQuery("Uzishda xato.", { show_alert: true });
    }
  });

  bot.action(/^mlink_([a-f0-9]{24})$/, async (ctx) => {
    try {
      const movieId = ctx.match[1];
      const movie = await Movie.findById(movieId);
      if (!movie) {
        return ctx.answerCbQuery("Film topilmadi.", { show_alert: true });
      }

      const userId = ctx.from.id;
      const userIdStr = userId.toString();
      const limit = parseInt(process.env.LIMIT) || 2;
      const isAdmin = checkIsAdmin(ctx);
      const isMember = await checkUserMembership(userId);

      let user = await User.findOne({ telegramId: userId });
      if (!user) {
        user = new User({
          telegramId: userId,
          firstName: ctx.from.first_name,
          username: ctx.from.username || "",
          accessCount: 0,
        });
        await user.save();
      }

      const hasAccessedBefore = movie.accessedBy?.includes(userIdStr);
      if (!isMember && user.accessCount >= limit && !hasAccessedBefore) {
        await ctx.answerCbQuery("Membership required.", { show_alert: true });
        return sendHardGate(ctx, limit);
      }

      if (!(await allowContent(ctx, user, movie._id, isAdmin))) {
        return;
      }

      const { recordMovieAccess } = await import("#utilities/movieAccess.js");
      const isFirstAccess = await recordMovieAccess({
        content: movie,
        user,
        from: ctx.from,
        ctx,
        contentType: "Movie",
      });

      await ctx.answerCbQuery(movie.name);

      const isInWatchlist = user.savedMovies?.includes(movie._id.toString());
      const keyboard = await generateInteractiveKeyboard(ctx, movie, isInWatchlist, isAdmin);

      await ctx.editMessageMedia(
        {
          type: "video",
          media: movie.movieUrl,
          caption: `🎬 <b>${movie.name.toUpperCase()}</b>\n\n<i>${movie.caption || ""}</i>`,
          parse_mode: "HTML",
        },
        {
          reply_markup: { inline_keyboard: keyboard },
        }
      );

      if (isFirstAccess) {
        sendUnlockReaction(ctx, movie, user, ctx.callbackQuery.message.message_id);
      }

      if (!isMember && isFirstAccess) {
        user.accessCount++;
        await user.save();
        if (user.accessCount === 1) {
          return sendSoftJoin(ctx);
        }
      }
    } catch (error) {
      console.error("Error in movie link navigation:", error);
      await ctx.answerCbQuery("Filmni ochishda xato.");
    }
  });

  bot.action(/ser_(.+)_(.+)_(.+)/, async (ctx) => {
    try {
      const seriesId = ctx.match[1];
      const seasonNum = ctx.match[2];
      const episodeNum = ctx.match[3];

      const series = await Series.findById(seriesId).select("-accessedBy").lean();
      if (!series) {return ctx.answerCbQuery("Series not found.");}

      const season = series.series.find(s => s.seasonNumber === seasonNum);
      if (!season) {return ctx.answerCbQuery("Season not found.");}

      const episode = season.episodes.find(e => e.episodeNumber === episodeNum);
      if (!episode) {return ctx.answerCbQuery("Episode not found.");}

      await ctx.answerCbQuery(`Season ${seasonNum}, Episode ${episodeNum}`);

      const { generateSeriesKeyboard } = await import("#utilities/seriesNav.js");
      const keyboard = generateSeriesKeyboard(series, seasonNum, episodeNum);
      
      const userId = ctx.from.id;
      const isAdmin = userId === parseInt(process.env.ADMIN_ID) || ctx.from.username?.toLowerCase() === process.env.ADMIN?.toLowerCase();
      const user = await User.findOne({ telegramId: userId.toString() }).select("savedMovies").lean();
      const isInWatchlist = user?.savedMovies?.includes(series._id.toString());
      
      const interactiveKeyboard = await generateInteractiveKeyboard(ctx, series, isInWatchlist, isAdmin);
      const fullKeyboard = [...keyboard, ...interactiveKeyboard];

      await ctx.editMessageMedia(
        {
          type: 'video',
          media: episode.fileId,
          caption: `<b>${series.name.toUpperCase()}</b>\n\nSeason ${seasonNum}, Episode ${episodeNum}\n\n<i>${series.caption || ""}</i>`,
          parse_mode: 'HTML',
        },
        {
          reply_markup: { inline_keyboard: fullKeyboard },
        }
      );

    } catch (error) {
      console.error("Error in series navigation:", error);
      await ctx.answerCbQuery("Error loading episode.");
    }
  });
}


