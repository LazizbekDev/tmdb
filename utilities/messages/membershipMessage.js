const channelUsername = () => process.env.CHANNEL_USERNAME;
// Kanalga a'zo bo'lmaganlarning jami bepul ochishi
export const freeLimit = () => parseInt(process.env.LIMIT, 10) || 2;

export function joinKeyboard() {
  const channel = channelUsername();
  return {
    inline_keyboard: [
      [{ text: "Join Channel", url: `https://t.me/${channel}` }],
      [{ text: "I have joined", callback_data: "check_membership" }],
    ],
  };
}

export function softJoinText() {
  return `<b>Unlock the full archive</b>

You just opened curated content from our private cinema library.

Join the official channel to keep watching every day, save titles to your watchlist, and never miss new releases.

<i>One tap — the library opens up.</i>`;
}

export function hardGateText(limit = freeLimit()) {
  return `<b>Membership required</b>

You've used your <b>${limit}</b> free unlock${limit === 1 ? "" : "s"}.

Join our official channel to unlock the full premium archive — movies, series, watchlist, and new releases, with a daily allowance.

<i>It takes a second. The library stays yours.</i>`;
}

export async function sendSoftJoin(ctx) {
  return ctx.reply(softJoinText(), {
    parse_mode: "HTML",
    reply_markup: joinKeyboard(),
  });
}

export async function sendHardGate(ctx, limit = freeLimit()) {
  return ctx.reply(hardGateText(limit), {
    parse_mode: "HTML",
    reply_markup: joinKeyboard(),
  });
}
