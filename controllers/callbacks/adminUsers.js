import { formatUserCard, setUserBlocked, userActionKeyboard } from "#utilities/adminUserSearch.js";
import { handleUserList, refreshUserCardMessage } from "#utilities/userList.js";

async function showUserCard(ctx, user) {
  if (await refreshUserCardMessage(ctx, user)) {
    return;
  }
  await ctx.reply(formatUserCard(user), { parse_mode: "HTML", reply_markup: userActionKeyboard(user) });
}

async function blockUser(ctx) {
  const targetId = ctx.match[1];
  if (targetId === String(process.env.ADMIN_ID)) {
    return ctx.answerCbQuery("Cannot block admin.", { show_alert: true });
  }
  const user = await setUserBlocked(targetId, true);
  if (!user) {
    return ctx.answerCbQuery("User not found.", { show_alert: true });
  }

  await ctx.answerCbQuery("User blocked.");
  await showUserCard(ctx, user);
  // User botni bloklagan bo'lishi mumkin, bu admin amaliga xalaqit bermaydi
  await ctx.telegram
    .sendMessage(targetId, "<b>Access restricted</b>\n\nYour access to this bot has been restricted.", { parse_mode: "HTML" })
    .catch(() => {});
}

async function unblockUser(ctx) {
  const user = await setUserBlocked(ctx.match[1], false);
  if (!user) {
    return ctx.answerCbQuery("User not found.", { show_alert: true });
  }
  await ctx.answerCbQuery("User unblocked.");
  await showUserCard(ctx, user);
}

async function startUserChat(ctx) {
  const targetId = ctx.match[1];
  ctx.session.step = `chatting_with_${targetId}`;
  await ctx.answerCbQuery(`Chat started with ${targetId}`);
  // ctx.reply inline xabarda ishlamaydi (chat yo'q)
  await ctx.telegram.sendMessage(
    ctx.chat?.id ?? ctx.from.id,
    `💬 <b>Chat Mode Enabled</b>\n\nAny message you send now will be forwarded to the user (ID: <code>${targetId}</code>).\n\nType <code>/endchat</code> to exit.`,
    {
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: [[{ text: "❌ End Chat", callback_data: "end_chat" }]] },
    }
  );
}

async function closeUserList(ctx) {
  await ctx.answerCbQuery();
  await ctx.deleteMessage();
}

export default function registerAdminUsers(bot) {
  bot.action(/^admin_user_list_(\d+)$/, (ctx) => handleUserList(ctx, bot, parseInt(ctx.match[1], 10)));
  bot.action(/^admin_block_(.+)$/, blockUser);
  bot.action(/^admin_unblock_(.+)$/, unblockUser);
  bot.action(/^chat_with_(.+)$/, startUserChat);
  bot.action("close_user_list", closeUserList);
}
