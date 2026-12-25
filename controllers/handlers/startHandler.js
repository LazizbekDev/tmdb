import User from "#model/User.js";
import { checkUserMembership, startMessage } from "#controllers/start.js";
import { startOnboarding } from "#controllers/handlers/onboardingHandler.js";
import { openSharedContent } from "#controllers/handlers/sharedContent.js";
import { isAdminFrom } from "#utilities/adminUserSearch.js";
import { isUnverified, rememberStartPayload, sendCaptcha } from "#utilities/captcha.js";
import { freeLimit, sendHardGate } from "#utilities/messages/membershipMessage.js";
import { confirmReferral, parseReferrer } from "#utilities/referral.js";

async function createUser(from, referrerId, isAdmin) {
  const telegramId = String(from.id);
  const user = new User({
    telegramId,
    firstName: from.first_name,
    username: from.username || "",
    captchaVerified: isAdmin,
  });
  // Faqat yangi user taklif hisoblanadi; o'zini o'zi taklif qilolmaydi
  if (referrerId && referrerId !== telegramId && (await User.exists({ telegramId: referrerId }))) {
    user.referredBy = referrerId;
  }
  return user.save();
}

// Qaytib kelgan user yana tavsiya olishi kerak
async function reactivate(user) {
  if (user.inActive || user.leftTheBot) {
    user.inActive = false;
    user.leftTheBot = false;
    await user.save();
  }
  return user;
}

export async function handleStart(ctx) {
  if (ctx.session) {
    delete ctx.session.step;
  }

  const { from } = ctx;
  const referrerId = parseReferrer(ctx.startPayload);
  const payload = referrerId ? "" : ctx.startPayload;
  const isAdmin = isAdminFrom(from);

  const [isMember, foundUser] = await Promise.all([
    checkUserMembership(from.id),
    User.findOne({ telegramId: from.id }),
  ]);
  const user = foundUser ? await reactivate(foundUser) : await createUser(from, referrerId, isAdmin);

  // Captchadan o'tmaguncha hech narsa yuborilmaydi va taklif hisoblanmaydi
  if (!isAdmin && isUnverified(user)) {
    rememberStartPayload(ctx, payload);
    return sendCaptcha(ctx);
  }

  if (isMember && user.referredBy && !user.referralConfirmed) {
    await confirmReferral(ctx.telegram, from.id);
  }

  if (!isAdmin && !isMember && user.accessCount >= freeLimit()) {
    return sendHardGate(ctx);
  }

  if (payload) {
    return openSharedContent(ctx, payload, { user, isMember, isAdmin });
  }

  if (!isAdmin && !user.onboardingCompleted) {
    return startOnboarding(ctx, user);
  }

  return startMessage(ctx);
}
