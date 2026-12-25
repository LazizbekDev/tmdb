import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import { adminNotifier } from "#utilities/admin_notifier.js";
import { suggestMovie } from "#controllers/suggestion.js";
import { generateHeader } from "#controllers/list/formatList.js";
import User from "#model/User.js";
import { handlePagination, checkIsAdmin } from "#utilities/utilities.js";
import { getTrendingContent } from "#utilities/trending.js";
import { settingsText, buildSettingsKeyboard } from "#utilities/messages/settingsMessage.js";
import { buildOverview } from "#utilities/stats/overview.js";
import { formatBrief } from "#utilities/stats/brief.js";
import { adminPanelRow } from "#utilities/publicUrl.js";
import { checkUserMembership } from "#controllers/start.js";
import { helpText, helpKeyboard } from "#utilities/messages/helpMessage.js";
import { sendReferralPage } from "#utilities/referralPage.js";

export function handleCommands(bot) {
  bot.command("help", async (ctx) => {
    try {
      const isMember = await checkUserMembership(ctx.from.id);
      await ctx.reply(
        helpText({
          botUsername: process.env.BOT_USERNAME,
          channelUsername: process.env.CHANNEL_USERNAME,
          isMember,
        }),
        {
          parse_mode: "HTML",
          reply_markup: helpKeyboard({ isMember }),
        }
      );
    } catch (error) {
      console.error("Error in /help command:", error);
      await ctx.reply("An error occurred while opening help.");
      await adminNotifier(bot, error, ctx, "Help command error");
    }
  });

  bot.command("invite", async (ctx) => {
    try {
      await sendReferralPage(ctx);
    } catch (error) {
      console.error("Error in /invite command:", error);
      await ctx.reply("An error occurred while opening your invites.");
      await adminNotifier(bot, error, ctx, "Invite command error");
    }
  });

  bot.command("trending", async (ctx) => {
    try {
      const trending = await getTrendingContent(5, 7);
      if (trending.length === 0) {
        return ctx.reply("No trending content found for this week.");
      }

      let message = "<b>🔥 TRENDING THIS WEEK</b>\n\n";
      const keyboard = [];

      trending.forEach((item, index) => {
        const icon = item.type === "movie" ? "🎥" : "🎬";
        message += `${index + 1}. ${icon} <b>${item.data.name}</b> (${item.count} views)\n`;
        keyboard.push([{ text: `${icon} Watch ${item.data.name}`, url: `https://t.me/${process.env.BOT_USERNAME}?start=${item.data._id}` }]);
      });

      message += "\n<i>Check out what everyone is watching! 🍿</i>";

      await ctx.reply(message, {
        parse_mode: "HTML",
        reply_markup: { inline_keyboard: keyboard }
      });
    } catch (error) {
      console.error("Error in /trending command:", error);
      await ctx.reply("An error occurred while fetching trending content.");
    }
  });

  bot.command("list", async (ctx) => {
    try {
      const page = parseInt(ctx.match?.[1] || 1);
      await handlePagination(ctx, bot, page, Movie, Series, 10, {}, "page_", generateHeader, "new");
    } catch (error) {
      console.error("Error in /list command:", error);
      await ctx.reply("An error occurred while processing your request.");
      await adminNotifier(bot, error, ctx, "List command error");
    }
  });

  bot.command("watchlist", async (ctx) => {
    try {
      const userId = ctx.from.id.toString();
      const user = await User.findOne({ telegramId: userId });

      if (!user || !user.savedMovies || user.savedMovies.length === 0) {
        return ctx.reply("Sizda hech qanday saqlangan filmlar yoki seriallar yo‘q.");
      }

      const page = parseInt(ctx.match?.[1] || 1);
      const query = { _id: { $in: user.savedMovies } };
      await handlePagination(ctx, bot, page, Movie, Series, 10, query, "watch_list_", generateHeader);
    } catch (error) {
      console.error("Error in /watch_list command:", error);
      await ctx.reply("An error occurred while processing your request.");
      await adminNotifier(bot, error, ctx, "Watch List command error");
    }
  });

  bot.command("settings", async (ctx) => {
    try {
      const userId = ctx.from.id.toString();
      const user = await User.findOne({ telegramId: userId });

      if (!user) {
        return ctx.reply("User not found.");
      }

      await ctx.reply(settingsText(user), {
        parse_mode: "HTML",
        reply_markup: { inline_keyboard: buildSettingsKeyboard(user) },
      });
    } catch (error) {
      console.error("Error in /settings command:", error);
      await ctx.reply("An error occurred while opening settings.");
      await adminNotifier(bot, error, ctx, "Settings command error");
    }
  });

  bot.command("show", async (ctx) => {
    try {
      if (ctx.from.id !== parseInt(process.env.ADMIN_ID)) {
        return ctx.reply("Sizda bu amalni bajarish uchun ruxsat yo‘q.");
      }

      const args = ctx.message.text.split(" ").slice(1);
      if (args.length < 1) {
        return ctx.reply("Iltimos, foydalanuvchi ID’sini kiriting. Masalan: /show 1622899126");
      }

      const userId = parseInt(args[0]);
      if (isNaN(userId)) {
        return ctx.reply("Foydalanuvchi ID’si raqam bo‘lishi kerak.");
      }

      const page = parseInt(args[1] || 1);
      const query = { accessedBy: userId.toString() };
      const showHeader = (moviesCount, seriesCount) =>
        `<b>Foydalanuvchi (ID: ${userId}) ko‘rgan kontent</b>\nFilmlar: ${moviesCount} | Seriallar: ${seriesCount}\n\n`;

      await handlePagination(ctx, bot, page, Movie, Series, 10, query, `show_${userId}_`, showHeader);
    } catch (error) {
      console.error("Error in /show command:", error);
      await ctx.reply("An error occurred while processing your request.");
      await adminNotifier(bot, error, ctx, "Show command error");
    }
  });

  // Qisqa xulosa va panel tugmasi. To'liq statistika va boshqaruv panelda.
  bot.command(["stat", "admin"], async (ctx) => {
    try {
      if (!checkIsAdmin(ctx)) {
        return await ctx.reply("Sizda bu amalni bajarish uchun ruxsat yo‘q.");
      }
      await ctx.sendChatAction("typing");
      await ctx.reply(formatBrief(await buildOverview(7)), {
        parse_mode: "HTML",
        reply_markup: { inline_keyboard: adminPanelRow() },
      });
    } catch (error) {
      console.error("Error in /stat command:", error);
      await ctx.reply("Statistikani olishda xatolik yuz berdi.");
      await adminNotifier(bot, error, ctx, "Stat command error");
    }
  });

  bot.command("suggest", async (ctx) => {
    try {
      await suggestMovie(bot, ctx.from.id);
    } catch (error) {
      console.error("Error in /suggest command:", error);
      await ctx.reply("An error occurred while processing your request.");
      await adminNotifier(bot, error, ctx, "Suggest command error");
    }
  });
}
