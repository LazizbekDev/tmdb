import { formatPublishAt, tomorrowAt } from "#utilities/scheduleParse.js";

export function scheduleKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "Hozir post qil", callback_data: "schedule_now" }],
      [{ text: "Ertaga 18:00", callback_data: "schedule_tomorrow" }],
      [{ text: "Boshqa vaqt", callback_data: "schedule_custom" }],
    ],
  };
}

export async function askChannelSchedule(ctx, pendingSaveType) {
  ctx.session.pendingSaveType = pendingSaveType;
  ctx.session.step = "schedule_channel_post";

  const text =
    "📅 <b>Kanalga qachon post qilinsin?</b>\n\nKontent botda hoziroq ochiladi. Kanal posti tanlangan vaqtda ketadi.";

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, {
        parse_mode: "HTML",
        reply_markup: scheduleKeyboard(),
      });
      return;
    } catch {
      // Original message may not be editable text
    }
  }

  await ctx.reply(text, {
    parse_mode: "HTML",
    reply_markup: scheduleKeyboard(),
  });
}

export async function runPendingSave(ctx, publishAt) {
  const type = ctx.session.pendingSaveType;
  if (!type) {
    await ctx.reply("Saqlash sessiyasi tugagan. Qaytadan /start orqali qo‘shing.");
    return;
  }

  if (type === "ai_movie" || type === "manual_movie") {
    ctx.session.movieData = ctx.session.movieData || {};
    ctx.session.movieData.channelPublishAt = publishAt;
    const { saveAiMovie, saveManualMovie } = await import("#controllers/add_new/movieSave.js");
    if (type === "ai_movie") {
      await saveAiMovie(ctx);
    } else {
      await saveManualMovie(ctx);
    }
  } else if (type === "series") {
    ctx.session.seriesData = ctx.session.seriesData || {};
    ctx.session.seriesData.channelPublishAt = publishAt;
    const saveSeries = (await import("#controllers/series/saveSeries.js")).default;
    await saveSeries(ctx);
  }

  delete ctx.session.pendingSaveType;
}

export async function handleScheduleCallback(ctx, action) {
  if (action === "schedule_now") {
    await ctx.answerCbQuery("Hozir post qilinadi.");
    await runPendingSave(ctx, new Date());
    return true;
  }

  if (action === "schedule_tomorrow") {
    const when = tomorrowAt(18, 0);
    await ctx.answerCbQuery(`Rejalashtirildi: ${formatPublishAt(when)}`);
    await runPendingSave(ctx, when);
    return true;
  }

  if (action === "schedule_custom") {
    ctx.session.step = "schedule_custom_time";
    await ctx.answerCbQuery();
    await ctx.reply(
      "Vaqtni yozing (Toshkent vaqti).\n\nNamuna:\n<code>18:00</code>\n<code>ertaga 18:00</code>\n<code>18.08 18:00</code>\n<code>2026-08-18 18:00</code>",
      { parse_mode: "HTML" }
    );
    return true;
  }

  return false;
}
