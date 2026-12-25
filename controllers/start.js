import NodeCache from "node-cache";
import { Telegram, TelegramError } from "telegraf";
import User from "#model/User.js";
import { isAdminFrom } from "#utilities/adminUserSearch.js";
import startMessages from "#utilities/messages/startMessage.js";

// Faqat ijobiy natija keshlanadi: kanalga hozirgina qo'shilgan user darhol o'tadi
const memberCache = new NodeCache({ stdTTL: 300 });

export const isMemberStatus = (member) =>
    ["member", "administrator", "creator"].includes(member?.status) ||
    (member?.status === "restricted" && member.is_member === true);

export const setMembershipCache = (userId, isMember) =>
    isMember ? memberCache.set(Number(userId), true) : memberCache.del(Number(userId));

// Telegraf tarmoq xatosidan tokenni o'chiradi, oddiy fetch esa uni log'ga chiqarib yuborardi
async function getChannelMember(userId) {
    try {
        return await new Telegram(process.env.BOT_TOKEN).getChatMember(process.env.ID, Number(userId));
    } catch (error) {
        if (error instanceof TelegramError) {
            return null;
        }
        throw error;
    }
}

// true — a'zo, false — a'zo emas, null — aniqlab bo'lmadi (Telegram xatosi)
export const fetchMembership = async (userId) => {
    if (memberCache.get(Number(userId))) {
        return true;
    }

    const member = await getChannelMember(userId);
    if (!member?.status) {
        return null;
    }

    const isMember = isMemberStatus(member);
    setMembershipCache(userId, isMember);
    return isMember;
};

export const checkUserMembership = async (userId) => (await fetchMembership(userId)) === true;

export const createUserLink = (user) => {
    return `tg://user?id=${user.id}`;
};

export const startMessage = async (ctx) => {
  const from = ctx.from || ctx.message?.from || ctx.callbackQuery?.from;
  if (!from) {
    throw new Error("No sender data available for start message");
  }

  const userId = from.id;

  const firstName = from.first_name || from.firstName || "there";
  const botUsername = process.env.BOT_USERNAME;
  const channelUsername = process.env.CHANNEL_USERNAME;

  const sendReply = async (text, options = {}) => {
    if (typeof ctx.reply === "function") {
      return ctx.reply(text, options);
    }

    const chatId = ctx.chat?.id || ctx.callbackQuery?.message?.chat?.id;
    if (chatId && typeof ctx.telegram?.sendMessage === "function") {
      return ctx.telegram.sendMessage(chatId, text, options);
    }

    throw new Error("No reply method available for start message");
  };

  if (isAdminFrom(from)) {
    const { text, keyboard } = startMessages.admin();
    return sendReply(text, { parse_mode: "HTML", reply_markup: { inline_keyboard: keyboard } });
  }

  if (await checkUserMembership(userId)) {
    await User.findOneAndUpdate(
      { telegramId: userId },
      { $set: { isSubscribed: true } },
      { new: true }
    );

    const messageData = startMessages.subscribed(
      firstName,
      botUsername
    );

    return sendReply(messageData.text, {
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: messageData.keyboard },
    });
  }

  const guest = startMessages.guest(firstName, botUsername, channelUsername);
  return sendReply(guest.text, {
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: guest.keyboard },
  });
};
