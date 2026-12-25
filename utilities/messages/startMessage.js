import { joinKeyboard } from "#utilities/messages/membershipMessage.js";
import { adminPanelRow } from "#utilities/publicUrl.js";
import { escapeHtml } from "#utilities/text.js";

const freeLimit = () => parseInt(process.env.LIMIT, 10) || 2;

function memberKeyboard() {
  return [
    [{ text: "Search", switch_inline_query_current_chat: "" }],
    [
      { text: "Trending", callback_data: "trending_list" },
      { text: "Library", callback_data: "page_1" },
    ],
    [{ text: "Contact Support", callback_data: "feedback" }],
    [{ text: "Request a Movie", callback_data: "send_movie_request" }],
    [{ text: "Invite friends", callback_data: "referral_info" }],
  ];
}

const startMessages = {
  admin: () => ({
    text: `<b>Boshqaruv</b>

Statistika, kino so'rovlari, kanal postlari va userlar panelda.

/stat — qisqa xulosa`,
    keyboard: [
      ...adminPanelRow(),
      [{ text: "➕ Kontent qo'shish", callback_data: "add" }],
      [
        { text: "🔍 Kino topish", switch_inline_query_current_chat: "" },
        { text: "👤 User topish", switch_inline_query_current_chat: "u " },
      ],
      [{ text: "🎞 Katalog", callback_data: "page_1" }],
    ],
  }),

  subscribed: (firstName, botUsername) => ({
    text: `<b>Welcome, ${escapeHtml(firstName)}</b>

<b>Premium Cinema Archive</b>
Curated movies and series — delivered privately, without clutter.

──────────────────
<b>What you can do</b>
• Instant search — type a title, or tap Search below
• Browse the full library with /list
• Save titles with Watchlist · /watchlist
• Raise your daily limit with /invite
• Share anywhere with <code>@${botUsername}</code>
• Need a guide? Send /help

<i>Your next watch starts here.</i>`,
    keyboard: memberKeyboard(),
  }),

  guest: (firstName, botUsername, channelUsername, limit = freeLimit()) => ({
    text: `<b>Welcome, ${escapeHtml(firstName)}</b>

<b>Premium Cinema Archive</b>
A private library of carefully selected movies and series — fast, focused, and built for real watching.

──────────────────
<b>How it works</b>
• Search by name or use <code>@${botUsername}</code> in any chat
• Open titles via deep links from our channel
• You get <b>${limit}</b> free unlock${limit === 1 ? "" : "s"} to try the archive
• Join <a href="https://t.me/${channelUsername}">@${channelUsername}</a> for daily access to the archive

Send /help anytime for the full guide.

<i>Join the channel below when you're ready — the archive is waiting.</i>`,
    keyboard: joinKeyboard().inline_keyboard,
  }),
};

export default startMessages;
