import { runPendingSave } from "#utilities/channelSchedule.js";
import { formatPublishAt, parseScheduleInput } from "#utilities/scheduleParse.js";

async function schedulePost(ctx, text) {
  const publishAt = parseScheduleInput(text);
  if (!publishAt) {
    return ctx.reply(
      "Vaqt formati noto‘g‘ri. Qayta yozing.\nNamuna: <code>18:00</code>, <code>ertaga 18:00</code>, <code>18.08 18:00</code>",
      { parse_mode: "HTML" }
    );
  }
  if (publishAt.getTime() <= Date.now()) {
    return ctx.reply("Vaqt kelajakda bo‘lishi kerak. Qayta yozing.");
  }
  await ctx.reply(`✅ Rejalashtirildi: <b>${formatPublishAt(publishAt)}</b>`, { parse_mode: "HTML" });
  await runPendingSave(ctx, publishAt);
}

export const textSteps = {
  schedule_channel_post: schedulePost,
  schedule_custom_time: schedulePost,
};
