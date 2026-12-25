import search from "#controllers/search.js";
import registerCallbacks from "#controllers/callbacks/index.js";
import { handleTextInput } from "#controllers/handlers/textHandler.js";
import { handleVideoOrDocument } from "#controllers/handlers/mediaHandler.js";
import { handleCommands } from "#controllers/handlers/commandHandler.js";
import { handleChatMemberUpdates, handleChannelMemberUpdate } from "#controllers/handlers/chatMemberHandler.js";
import { handleStart } from "#controllers/handlers/startHandler.js";
import { CAPTCHA_PREFIX, handleCaptchaCallback, isUnverified, sendCaptcha } from "#utilities/captcha.js";
import { adminCallbackGuard } from "#utilities/adminGuard.js";
import { errorBoundary } from "#utilities/errorBoundary.js";
import replyToUser from "#controllers/feedback/replyToUser.js";

export default function setupActions(bot) {
  // Birinchi turishi shart: quyidagi hamma middleware va handler xatosini ushlaydi
  bot.use(errorBoundary);

  bot.use(async (ctx, next) => {
    const from = ctx.from;
    if (!from) {
      return next();
    }

    const { isAdminFrom, BLOCKED_USER_REPLY } = await import("#utilities/adminUserSearch.js");
    if (isAdminFrom(from)) {
      return next();
    }

    if (ctx.updateType === "my_chat_member" || ctx.updateType === "chat_member" || ctx.inlineQuery) {
      return next();
    }

    const User = (await import("#model/User.js")).default;
    const blocked = await User.exists({ telegramId: String(from.id), isBlocked: true });
    if (!blocked) {
      return next();
    }

    if (ctx.callbackQuery) {
      await ctx.answerCbQuery("Access restricted.", { show_alert: true });
      return;
    }

    if (ctx.message) {
      await ctx.reply(BLOCKED_USER_REPLY, { parse_mode: "HTML" });
    }
  });

  // Captcha: o'tmagan userlar bot hisoblanadi, hech narsa olmaydi
  bot.use(async (ctx, next) => {
    const from = ctx.from;
    if (!from || ctx.updateType === "my_chat_member" || ctx.updateType === "chat_member") {
      return next();
    }

    const { isAdminFrom } = await import("#utilities/adminUserSearch.js");
    if (isAdminFrom(from)) {
      return next();
    }

    const User = (await import("#model/User.js")).default;
    const user = await User.findOne({ telegramId: String(from.id) }).select("captchaVerified").lean();

    // Hali /start bosmagan user (bazada yo'q) ham o'tkazilmaydi
    if (user && !isUnverified(user)) {
      return next();
    }

    if (ctx.inlineQuery) {
      return ctx.answerInlineQuery([], {
        cache_time: 1,
        is_personal: true,
        button: { text: "Verify to continue", start_parameter: "verify" },
      });
    }

    if (ctx.callbackQuery) {
      if (ctx.callbackQuery.data?.startsWith(CAPTCHA_PREFIX)) {
        return handleCaptchaCallback(ctx);
      }
      await ctx.answerCbQuery("Please verify first: send /start", { show_alert: true });
      return;
    }

    if (ctx.message) {
      // /start captchani o'zi chiqaradi (userni yaratadi, taklifni saqlaydi)
      if (/^\/start(@\w+)?(\s|$)/.test(ctx.message.text || "")) {
        return next();
      }
      if (!user) {
        return ctx.reply("👋 Please send /start to begin.");
      }
      return sendCaptcha(ctx);
    }
  });

  bot.use(adminCallbackGuard);

  // Handle /start command
  bot.start((ctx) => handleStart(ctx));

  // Handle commands
  handleCommands(bot);

  // Handle reply and messages commands
  replyToUser(bot);

  // Handle inline queries
  bot.on("inline_query", search);

  // return shart: session faqat handler tugagach saqlanadi
  // Handle video and document messages
  bot.on(["video", "document"], (ctx) => {
    if (ctx.message.via_bot) {return;}
    return handleVideoOrDocument(ctx);
  });

  // Handle text input
  bot.on("text", (ctx) => {
    if (ctx.message.via_bot) {return;}
    return handleTextInput(ctx);
  });

  // Handle callback queries
  registerCallbacks(bot);

  // Handle chat member updates
  bot.on("my_chat_member", handleChatMemberUpdates);
  bot.on("chat_member", handleChannelMemberUpdate);
}
