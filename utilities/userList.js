import User from "#model/User.js";
import { formatUserCard, userActionKeyboard } from "#utilities/adminUserSearch.js";
import { escapeHtml } from "#utilities/text.js";

export async function handleUserList(ctx, bot, page = 0) {
  const limit = 10;
  const skip = page * limit;

  const totalUsers = await User.countDocuments();
  const users = await User.find().skip(skip).limit(limit).sort({ lastAccessed: -1 });

  let message = `👥 <b>Users List (Total: ${totalUsers})</b>\n\n`;
  message += `<i>Tip: Find a user faster — tap Find User and type a name after <code>u </code></i>\n\n`;
  const keyboard = [
    [{ text: "Find User", switch_inline_query_current_chat: "u " }],
  ];

  for (const user of users) {
    let name = user.firstName;
    let username = user.username;

    if (!name) {
      try {
        const chat = await bot.telegram.getChat(user.telegramId);
        name = chat.first_name || "User";
        username = chat.username || "";

        await User.updateOne(
          { telegramId: user.telegramId },
          { $set: { firstName: name, username } }
        );
      } catch (err) {
        name = "User";
        console.error(`Could not fetch info for ${user.telegramId}:`, err.message);
      }
    }

    const usernameDisplay = username ? ` (@${username})` : "";
    const blockedTag = user.isBlocked ? " 🚫" : "";
    message += `👤 <a href='tg://user?id=${user.telegramId}'>${escapeHtml(name)}</a>${usernameDisplay}${blockedTag}\n`;
    keyboard.push([
      { text: `Chat ${name}`, callback_data: `chat_with_${user.telegramId}` },
      {
        text: user.isBlocked ? "Unblock" : "Block",
        callback_data: user.isBlocked
          ? `admin_unblock_${user.telegramId}`
          : `admin_block_${user.telegramId}`,
      },
    ]);
  }

  const navButtons = [];
  if (page > 0) {
    navButtons.push({ text: "⬅️ Previous", callback_data: `admin_user_list_${page - 1}` });
  }
  if (skip + limit < totalUsers) {
    navButtons.push({ text: "Next ➡️", callback_data: `admin_user_list_${page + 1}` });
  }
  if (navButtons.length > 0) {
    keyboard.push(navButtons);
  }

  keyboard.push([{ text: "❌ Close", callback_data: "close_user_list" }]);

  if (ctx.callbackQuery) {
    await ctx.editMessageText(message, {
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: keyboard },
    });
  } else {
    await ctx.reply(message, {
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: keyboard },
    });
  }
}

export async function refreshUserCardMessage(ctx, user) {
  if (!user) {
    return false;
  }
  try {
    await ctx.editMessageText(formatUserCard(user), {
      parse_mode: "HTML",
      reply_markup: userActionKeyboard(user),
    });
    return true;
  } catch {
    return false;
  }
}
