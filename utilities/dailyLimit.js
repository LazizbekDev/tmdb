import User from "#model/User.js";
import { tashkentParts } from "#utilities/scheduleParse.js";
import { countCountedReferrals, recheckPendingReferrals, verifyConfirmedReferrals } from "#utilities/referral.js";
import { sendDailyLimitReached } from "#utilities/messages/referralMessage.js";

export const baseDailyLimit = () => parseInt(process.env.DAILY_LIMIT, 10) || 5;
export const referralBonus = () => parseInt(process.env.REFERRAL_BONUS, 10) || 1;

export const getDailyLimit = (confirmedCount) => baseDailyLimit() + confirmedCount * referralBonus();

// Kun Toshkent vaqti bilan 00:00 da yangilanadi
export const todayKey = (date = new Date()) => {
  const { year, month, day } = tashkentParts(date);
  return `${year}-${month}-${day}`;
};

// Atomar: bir vaqtda kelgan so'rovlar ham limitdan o'tib keta olmaydi.
// Bugun olingan kontentni qayta ochish limitdan yemaydi.
export async function reserveDailySlot(userId, contentId, limit, today = todayKey()) {
  await User.updateOne(
    { _id: userId, dailyDate: { $ne: today } },
    { $set: { dailyDate: today, dailyContent: [] } }
  );

  const id = String(contentId);
  const result = await User.updateOne(
    {
      _id: userId,
      dailyDate: today,
      $or: [{ dailyContent: id }, { [`dailyContent.${limit - 1}`]: { $exists: false } }],
    },
    { $addToSet: { dailyContent: id } }
  );

  return result.matchedCount === 1;
}

// true — kontent berish mumkin; false — limit tugagan, xabar yuborildi
export async function allowContent(ctx, user, contentId, isAdmin) {
  if (isAdmin) {
    return true;
  }

  // Asosiy limit ichida referallarni tekshirishga hojat yo'q
  if (await reserveDailySlot(user._id, contentId, baseDailyLimit())) {
    return true;
  }

  await verifyConfirmedReferrals(user.telegramId);
  let limit = getDailyLimit(await countCountedReferrals(user.telegramId));
  if (await reserveDailySlot(user._id, contentId, limit)) {
    return true;
  }

  // Rad etishdan oldin: kutilayotgan do'stlar kanalga qo'shilgan bo'lishi mumkin
  if (await recheckPendingReferrals(ctx.telegram, user.telegramId)) {
    limit = getDailyLimit(await countCountedReferrals(user.telegramId));
    if (await reserveDailySlot(user._id, contentId, limit)) {
      return true;
    }
  }

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery("Daily limit reached.");
  }
  await sendDailyLimitReached(ctx, limit, user.telegramId);
  return false;
}
