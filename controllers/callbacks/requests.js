import UserSubmission from "#model/FilmRequest.js";

async function askRequestName(ctx) {
  await ctx.answerCbQuery("We will post it to channel");
  await ctx.reply("Send name of the film name that you want to watch");
  ctx.session.step = "awaitingRequestName";
}

// Inline qidiruvda topilmagan nom uchun tugma. Admin so'rovni panelda va kunlik xulosada ko'radi.
async function submitRequest(ctx) {
  const title = ctx.match[1];
  await UserSubmission.create({
    userId: ctx.from.id,
    name: ctx.from.first_name,
    request: title,
    timestamp: new Date(),
  });
  await ctx.answerCbQuery(`✅ Your request for "${title}" has been submitted successfully!`);
}

async function startSupportChat(ctx) {
  ctx.session.step = "chatting_with_admin";
  await ctx.answerCbQuery("Support chat started.");
  await ctx.reply(
    "💬 <b>Admin Support Chat</b>\n\nYou can now send messages directly to our admin team. We will get back to you as soon as possible!\n\nType <code>/endchat</code> to exit.",
    {
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: [[{ text: "❌ End Chat", callback_data: "end_chat" }]] },
    }
  );
}

async function endChat(ctx) {
  delete ctx.session.step;
  await ctx.answerCbQuery("Chat ended.");
  await ctx.reply("❌ Chat session closed.");
}

export default function registerRequests(bot) {
  bot.action("send_movie_request", askRequestName);
  bot.action(/^request_(.+)$/s, submitRequest);
  bot.action("feedback", startSupportChat);
  bot.action("end_chat", endChat);
}
