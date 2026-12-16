import User from "#model/User.js";
import { getDailyLimit, referralBonus, todayKey } from "#utilities/dailyLimit.js";
import {
  countReferrals,
  countCountedReferrals,
  countPendingReferrals,
  recheckPendingReferrals,
  verifyConfirmedReferrals,
  maxReferrals,
  maxReferralsPerDay,
} from "#utilities/referral.js";
import { referralText, referralKeyboard } from "#utilities/messages/referralMessage.js";

export async function sendReferralPage(ctx) {
  const telegramId = String(ctx.from.id);
  const user = await User.findOne({ telegramId }).select("dailyDate dailyContent").lean();
  if (!user) {
    return ctx.reply("Send /start first.");
  }

  await verifyConfirmedReferrals(telegramId);
  await recheckPendingReferrals(ctx.telegram, telegramId);
  const [confirmed, counted, pending] = await Promise.all([
    countReferrals(telegramId),
    countCountedReferrals(telegramId),
    countPendingReferrals(telegramId),
  ]);

  return ctx.reply(
    referralText({
      telegramId,
      confirmed,
      pending,
      counted,
      maxTotal: maxReferrals(),
      maxPerDay: maxReferralsPerDay(),
      limit: getDailyLimit(counted),
      used: user.dailyDate === todayKey() ? user.dailyContent?.length || 0 : 0,
      bonus: referralBonus(),
    }),
    { parse_mode: "HTML", reply_markup: referralKeyboard(telegramId) }
  );
}
