import User from "#model/User.js";
import { handleOnboardingCallback, startOnboarding } from "#controllers/handlers/onboardingHandler.js";
import { buildSettingsKeyboard, settingsText } from "#utilities/messages/settingsMessage.js";

const setNotifications = (enabled) => async (ctx) => {
  const user = await User.findOneAndUpdate(
    { telegramId: String(ctx.from.id) },
    { $set: { notificationsEnabled: enabled } },
    { new: true }
  );
  await ctx.answerCbQuery(enabled ? "Notifications enabled." : "Notifications disabled.", { show_alert: true });
  await ctx.editMessageText(settingsText(user), {
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: buildSettingsKeyboard(user) },
  });
};

async function showGenres(ctx) {
  await ctx.answerCbQuery();
  await ctx.editMessageText(
    "🎭 <b>Favorite genres</b>\n\nYou can update your preferences later from onboarding. Re-run onboarding to choose them again.",
    {
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: [[{ text: "🔄 Restart onboarding", callback_data: "settings_reonboard" }]] },
    }
  );
}

async function restartOnboarding(ctx) {
  const user = await User.findOne({ telegramId: String(ctx.from.id) });
  await ctx.answerCbQuery("Restarting onboarding.");
  await ctx.editMessageText("🧭 Let's set up your taste again.", { parse_mode: "HTML" });
  await startOnboarding(ctx, user);
}

async function continueOnboarding(ctx, next) {
  const handled = await handleOnboardingCallback(ctx, ctx.match[0]);
  return handled === false ? next() : undefined;
}

export default function registerSettings(bot) {
  bot.action(/^onboard_.+$/, continueOnboarding);
  bot.action("settings_notify_on", setNotifications(true));
  bot.action("settings_notify_off", setNotifications(false));
  bot.action("settings_genres", showGenres);
  bot.action("settings_reonboard", restartOnboarding);
}
