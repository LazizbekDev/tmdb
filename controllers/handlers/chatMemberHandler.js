import User from "#model/User.js";
import { removeBlockedUser } from "#utilities/blockedUsers.js";
import { adminNotifier } from "#utilities/admin_notifier.js";
import { isMemberStatus, setMembershipCache } from "#controllers/start.js";
import { confirmReferral, revokeReferral } from "#utilities/referral.js";

export async function handleChatMemberUpdates(ctx) {
  try {
    const { chat, from, new_chat_member: member } = ctx.update.my_chat_member;
    // Guruh/kanaldagi o'zgarishlar userga aloqador emas
    if (chat.type !== "private") {
      return;
    }

    if (member.status === "kicked") {
      await removeBlockedUser(from.id);
      console.log(`User ${from.id} has blocked the bot.`);
    } else if (member.status === "member") {
      await User.updateOne({ telegramId: String(from.id) }, { $set: { leftTheBot: false, inActive: false } });
    }
  } catch (error) {
    console.error("Error in my_chat_member handler:", error);
    await adminNotifier(ctx, error, ctx, "my_chat_member error");
  }
}

// Asosiy kanalga kirish/chiqish (bot kanalda admin bo'lishi kerak)
export async function handleChannelMemberUpdate(ctx) {
  try {
    const { chat, new_chat_member: member } = ctx.update.chat_member;
    const channelId = process.env.ID;
    if (String(chat.id) !== channelId && `@${chat.username}` !== channelId) {
      return;
    }

    const userId = member.user.id;
    const isMember = isMemberStatus(member);
    setMembershipCache(userId, isMember);

    if (isMember) {
      await confirmReferral(ctx.telegram, userId);
    } else {
      await revokeReferral(userId);
    }
  } catch (error) {
    console.error("Error in chat_member handler:", error);
  }
}
