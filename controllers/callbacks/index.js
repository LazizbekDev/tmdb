import registerAddContent from "#controllers/callbacks/addContent.js";
import registerAdminUsers from "#controllers/callbacks/adminUsers.js";
import registerBrowse from "#controllers/callbacks/browse.js";
import registerEpisodes from "#controllers/callbacks/episodes.js";
import registerMovieLinks from "#controllers/callbacks/movieLinks.js";
import registerPlayback from "#controllers/callbacks/playback.js";
import registerReactions from "#controllers/callbacks/reactions.js";
import registerRequests from "#controllers/callbacks/requests.js";
import registerSettings from "#controllers/callbacks/settings.js";
import registerUpdateContent from "#controllers/callbacks/updateContent.js";

// Admin tugmalari bu yerga yetib kelguncha adminCallbackGuard'dan o'tgan bo'ladi
export default function registerCallbacks(bot) {
  registerAddContent(bot);
  registerAdminUsers(bot);
  registerBrowse(bot);
  registerEpisodes(bot);
  registerMovieLinks(bot);
  registerPlayback(bot);
  registerReactions(bot);
  registerRequests(bot);
  registerSettings(bot);
  registerUpdateContent(bot);

  // Eskirgan tugma: javob berilmasa Telegram'da yuklanish belgisi aylanib turadi
  bot.on("callback_query", (ctx) => ctx.answerCbQuery());
}
