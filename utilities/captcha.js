import crypto from "crypto";
import User from "#model/User.js";
import { checkUserMembership, startMessage } from "#controllers/start.js";
import { startOnboarding } from "#controllers/handlers/onboardingHandler.js";
import { confirmReferral } from "#utilities/referral.js";

const CAPTCHA_TTL_MS = 5 * 60 * 1000;
export const CAPTCHA_PREFIX = "captcha_";

// Faqat captchaVerified === true o'tgan hisoblanadi; false yoki maydon yo'q (eski userlar) — o'tmagan.
export const isUnverified = (user) => user?.captchaVerified !== true;

const EMOJIS = [
  ["🐶", "Dog"], ["🐱", "Cat"], ["🐟", "Fish"], ["🐦", "Bird"], ["🐴", "Horse"], ["🐸", "Frog"],
  ["🍎", "Apple"], ["🍌", "Banana"], ["🍕", "Pizza"], ["🚗", "Car"], ["✈️", "Airplane"], ["⚽", "Football"],
  ["🌳", "Tree"], ["🌙", "Moon"], ["⭐", "Star"], ["🔥", "Fire"], ["🏠", "House"], ["🔑", "Key"],
  ["🎸", "Guitar"], ["🚲", "Bicycle"], ["☂️", "Umbrella"], ["🎈", "Balloon"], ["🍩", "Donut"], ["🐘", "Elephant"],
];

function buildChallenge() {
  const pool = EMOJIS.map((item) => ({ item, key: crypto.randomInt(0, 1e6) }))
    .sort((x, y) => x.key - y.key)
    .map((x) => x.item);
  const choices = pool.slice(0, 4);
  const [answer, name] = choices[crypto.randomInt(0, choices.length)];
  return { name, answer, options: choices.map(([emoji]) => emoji) };
}

export async function sendCaptcha(ctx, { notice } = {}) {
  const challenge = buildChallenge();
  ctx.session = ctx.session || {};
  ctx.session.captcha = {
    answer: challenge.answer,
    expiresAt: Date.now() + CAPTCHA_TTL_MS,
    attempts: ctx.session.captcha?.attempts || 0,
    payload: ctx.session.captcha?.payload,
  };

  const text =
    `${notice ? `${notice}\n\n` : ""}<b>🤖 Human check</b>\n\n` +
    `To use the bot, tap the correct picture:\n\n<b>${challenge.name}</b>`;

  return ctx.reply(text, {
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        challenge.options.map((emoji) => ({ text: emoji, callback_data: `${CAPTCHA_PREFIX}${emoji}` })),
      ],
    },
  });
}

export function rememberStartPayload(ctx, payload) {
  ctx.session = ctx.session || {};
  ctx.session.captcha = { ...(ctx.session.captcha || {}), payload: payload || undefined };
}

export async function handleCaptchaCallback(ctx) {
  const chosen = ctx.callbackQuery.data.slice(CAPTCHA_PREFIX.length);
  const state = ctx.session?.captcha;

  const user = await User.findOne({ telegramId: String(ctx.from.id) }).select("captchaVerified onboardingCompleted").lean();
  if (!user || !isUnverified(user)) {
    await ctx.answerCbQuery("Already verified.");
    return;
  }

  if (!state || state.expiresAt < Date.now()) {
    await ctx.answerCbQuery("Expired, new question sent.");
    await ctx.deleteMessage().catch(() => {});
    return sendCaptcha(ctx);
  }

  if (chosen !== state.answer) {
    state.attempts = (state.attempts || 0) + 1;
    await ctx.answerCbQuery("Wrong answer, try again.", { show_alert: false });
    await ctx.deleteMessage().catch(() => {});
    return sendCaptcha(ctx, { notice: "❌ Wrong answer." });
  }

  const payload = state.payload;
  delete ctx.session.captcha;

  await User.updateOne({ telegramId: String(ctx.from.id) }, { $set: { captchaVerified: true } });
  await ctx.answerCbQuery("Verified ✅");
  await ctx.deleteMessage().catch(() => {});

  // Taklif faqat captchadan o'tgandan keyin hisoblanadi
  if (await checkUserMembership(ctx.from.id)) {
    await confirmReferral(ctx.telegram, ctx.from.id);
  }

  if (payload) {
    await ctx.reply("<b>✅ Verified!</b> Tap below to open your movie.", {
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [[{ text: "▶️ Open", url: `https://t.me/${ctx.botInfo.username}?start=${payload}` }]],
      },
    });
    return;
  }

  return user.onboardingCompleted ? startMessage(ctx) : startOnboarding(ctx, user);
}
