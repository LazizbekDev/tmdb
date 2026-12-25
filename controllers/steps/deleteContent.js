import Movie from "#model/MovieModel.js";
import { unlinkMovie } from "#utilities/movieLinks.js";
import { findContentById } from "#utilities/utilities.js";
import { escapeHtml } from "#utilities/text.js";

const removeKeyboard = { reply_markup: { remove_keyboard: true } };

export async function confirmDeletion(ctx, text, contentId) {
  if (text === "CANCEL") {
    delete ctx.session.step;
    return ctx.reply("Deletion cancelled.", removeKeyboard);
  }

  const content = await findContentById(contentId);
  if (!content) {
    delete ctx.session.step;
    return ctx.reply("Content not found.", removeKeyboard);
  }

  if (text !== `sudo delete ${content.name}`) {
    return ctx.reply(
      `Incorrect confirmation text.\nPlease enter "<code>sudo delete ${escapeHtml(content.name)}</code>" to confirm or type <code>CANCEL</code> to abort.`,
      { parse_mode: "HTML" }
    );
  }

  if (content instanceof Movie) {
    await unlinkMovie(contentId);
  }
  await content.deleteOne();
  delete ctx.session.step;
  await ctx.reply(`"<b>${escapeHtml(content.name)}</b>" has been successfully deleted.`, { parse_mode: "HTML", ...removeKeyboard });
}
