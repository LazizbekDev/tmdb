import User from "#model/User.js";
import NodeCache from "node-cache";
import { checkUserMembership, fetchMembership } from "#controllers/start.js";
import { tashkentParts } from "#utilities/scheduleParse.js";

// Soxta akkauntlar zararini cheklash: limitga ta'sir qiladigan do'stlar soni
export const maxReferrals = () => parseInt(process.env.MAX_REFERRALS, 10) || 10;
export const maxReferralsPerDay = () => parseInt(process.env.MAX_REFERRALS_PER_DAY, 10) || 3;

// Tasdiqlanganlar a'zoligi har inviter uchun soatiga bir marta qayta tekshiriladi
const verifiedRecently = new NodeCache({ stdTTL: 3600 });

export const parseReferrer = (payload) => payload?.match(/^ref_(\d+)$/)?.[1] || null;

export const referralLink = (telegramId) =>
  `https://t.me/${process.env.BOT_USERNAME}?start=ref_${telegramId}`;

export const countReferrals = (telegramId) =>
  User.countDocuments({ referredBy: String(telegramId), referralConfirmed: true });

// Limitga qo'shiladigan son: bir kunda tasdiqlanganlardan ko'pi bilan N ta, jami ko'pi bilan M ta
export async function countCountedReferrals(telegramId) {
  const friends = await User.find({ referredBy: String(telegramId), referralConfirmed: true })
    .select("referralConfirmedAt")
    .lean();

  const perDay = new Map();
  for (const { referralConfirmedAt } of friends) {
    const { year, month, day } = tashkentParts(referralConfirmedAt || new Date(0));
    const key = `${year}-${month}-${day}`;
    perDay.set(key, (perDay.get(key) || 0) + 1);
  }

  const total = [...perDay.values()].reduce((sum, n) => sum + Math.min(n, maxReferralsPerDay()), 0);
  return Math.min(total, maxReferrals());
}

export const revokeReferral = (telegramId) =>
  User.updateOne(
    { telegramId: String(telegramId), referralConfirmed: true },
    { $set: { referralConfirmed: false } }
  );

// Kanaldan chiqib ketganlarni hisobdan chiqaradi (chat_member xabari o'tkazib yuborilgan bo'lsa)
export async function verifyConfirmedReferrals(inviterId) {
  if (verifiedRecently.get(String(inviterId))) {
    return;
  }

  const friends = await User.find({ referredBy: String(inviterId), referralConfirmed: true })
    .select("telegramId")
    .limit(100)
    .lean();

  await Promise.all(
    friends.map(async ({ telegramId }) => {
      try {
        // faqat aniq "a'zo emas" bo'lsa; Telegram xatosida hisob saqlanadi
        if ((await fetchMembership(telegramId)) === false) {
          await revokeReferral(telegramId);
        }
      } catch (error) {
        console.error(`Referral verify failed for ${telegramId}:`, error.message);
      }
    })
  );
  verifiedRecently.set(String(inviterId), true);
}

export const countPendingReferrals = (telegramId) =>
  User.countDocuments({ referredBy: String(telegramId), referralConfirmed: { $ne: true } });

// Taklif qilingan user kanalga a'zo bo'lgani ma'lum bo'lganda chaqiriladi.
// Atomar: bitta do'st faqat bir marta hisoblanadi.
export async function confirmReferral(telegram, telegramId) {
  const invited = await User.findOneAndUpdate(
    {
      telegramId: String(telegramId),
      referredBy: { $exists: true },
      referralConfirmed: { $ne: true },
      captchaVerified: true,
    },
    // birinchi tasdiqlangan sana saqlanib qoladi: chiqib-qayta kirish yangi kun ochmaydi
    [{ $set: { referralConfirmed: true, referralConfirmedAt: { $ifNull: ["$referralConfirmedAt", "$$NOW"] } } }]
  )
    .select("referredBy referralConfirmedAt")
    .lean();

  if (!invited) {
    return false;
  }

  // qayta qo'shilganda inviterga yana xabar yuborilmaydi
  if (invited.referralConfirmedAt) {
    return true;
  }

  try {
    await telegram.sendMessage(
      invited.referredBy,
      "🎉 A friend you invited joined the channel. See your daily limit in /invite."
    );
  } catch (error) {
    console.error("Failed to notify inviter:", error.message);
  }
  return true;
}

// Do'st kanalga qo'shilib, botga qaytmagan bo'lishi mumkin. Tasdiqlanganlar sonini qaytaradi.
export async function recheckPendingReferrals(telegram, inviterId) {
  const pending = await User.find({
    referredBy: String(inviterId),
    referralConfirmed: { $ne: true },
  })
    .select("telegramId")
    .limit(30)
    .lean();

  const results = await Promise.all(
    pending.map(async ({ telegramId }) => {
      try {
        return (await checkUserMembership(telegramId)) && (await confirmReferral(telegram, telegramId));
      } catch (error) {
        console.error(`Referral recheck failed for ${telegramId}:`, error.message);
        return false;
      }
    })
  );

  return results.filter(Boolean).length;
}
