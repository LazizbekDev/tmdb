import { checkIsAdmin } from "#utilities/utilities.js";

// Faqat admin bosadigan tugmalar. Yangi admin tugmasi qo'shilsa shu yerga ham yoziladi.
const ADMIN_CALLBACK = new RegExp(
  "^(" +
    [
      "add$", "add_season$", "new_season_", "ai_add_", "manual_add_", "skip_teaser_", "done_series$", "next_season_add$",
      "schedule_", "link_", "unlink_movie_", "admin_", "chat_with_", "show_",
      "add_episode_", "manage_episodes_", "delete_", "update_", "leave_", "series_update_done$",
      "save_(?!later_)",
    ].join("|") +
    ")"
);

// callback_data'ni klient soxtalashtira oladi: tugma ko'rinmasligi himoya emas
export async function adminCallbackGuard(ctx, next) {
  if (ADMIN_CALLBACK.test(ctx.callbackQuery?.data || "") && !checkIsAdmin(ctx)) {
    await ctx.answerCbQuery("No permission.", { show_alert: true });
    return;
  }
  return next();
}
