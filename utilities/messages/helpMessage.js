import { joinKeyboard } from "#utilities/messages/membershipMessage.js";
import { baseDailyLimit } from "#utilities/dailyLimit.js";

const freeLimit = () => parseInt(process.env.LIMIT, 10) || 2;

export function helpText({ botUsername, channelUsername, isMember }) {
  const limit = freeLimit();
  const daily = baseDailyLimit();

  return `<b>How to use this bot</b>

This is a <b>premium cinema archive</b> — curated movies and series delivered privately on Telegram.

──────────────────
<b>Find & watch</b>
• Type a movie or series name in this chat
• /list — browse the full library
• Inline: <code>@${botUsername} title</code> in any chat
• Open channel posts via the Watch / start link

──────────────────
<b>Your library</b>
• /watchlist — titles you saved
• /trending — what's popular this week
• /suggest — a personal pick
• /settings — notifications & preferences

──────────────────
<b>Access</b>
${isMember
    ? `• Channel members get <b>${daily}</b> titles a day.
• /invite — each friend who joins the channel raises your limit.`
    : `• Guests get <b>${limit}</b> free unlock${limit === 1 ? "" : "s"}.
• Join <a href="https://t.me/${channelUsername}">@${channelUsername}</a> for <b>${daily}</b> titles a day, watchlist, and new releases.`}

──────────────────
<b>Need something else?</b>
• Request a title from the main menu
• Contact support from /start

Send /start to return to the main menu.`;
}

export function helpKeyboard({ isMember }) {
  const rows = [
    [{ text: "Search", switch_inline_query_current_chat: "" }],
    [{ text: "Library", callback_data: "page_1" }],
  ];

  if (!isMember) {
    rows.unshift(...joinKeyboard().inline_keyboard);
  }

  return { inline_keyboard: rows };
}
