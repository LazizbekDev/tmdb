import { referralLink } from "#utilities/referral.js";

export function referralKeyboard(telegramId) {
  const url = encodeURIComponent(referralLink(telegramId));
  const text = encodeURIComponent("Watch movies and series with me 🍿");
  return {
    inline_keyboard: [
      [{ text: "📨 Invite friends", url: `https://t.me/share/url?url=${url}&text=${text}` }],
      [{ text: "👥 My invites", callback_data: "referral_info" }],
    ],
  };
}

export function referralText({ telegramId, confirmed, counted, pending, limit, used, bonus, maxTotal, maxPerDay }) {
  return `<b>Invite friends — raise your daily limit</b>

📊 Today: <b>${used}</b> of <b>${limit}</b> titles used
✅ Confirmed friends: <b>${confirmed}</b>
➕ Counted toward your limit: <b>${counted}</b> of <b>${maxTotal}</b>
⏳ Not confirmed (not in the channel): <b>${pending}</b>

Each friend who joins the channel adds <b>+${bonus}</b> to your daily limit.
Up to <b>${maxPerDay}</b> friends per day count, and friends who leave the channel are removed.

Your link:
<code>${referralLink(telegramId)}</code>`;
}

export function sendDailyLimitReached(ctx, limit, telegramId) {
  return ctx.reply(
    `<b>Daily limit reached</b>

You've opened <b>${limit}</b> titles today. The limit resets at 00:00 (Tashkent time).

Want more? Invite friends — every friend who joins the channel raises your daily limit.`,
    { parse_mode: "HTML", reply_markup: referralKeyboard(telegramId) }
  );
}
