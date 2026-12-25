import Series from "#model/SeriesModel.js";
import { getContentById, sendUpdateMessage } from "#utilities/updateFilm.js";
import { findContentById } from "#utilities/utilities.js";
import { escapeHtml } from "#utilities/text.js";

const ASK_KEYWORDS = {
  step: "keywords_input",
  text: "Please choose an option for the keywords or send new keywords to update:",
  keyboard: "keywords",
};

// "Leave current ..." bosilgach qaysi maydonga o'tiladi
const AFTER_LEAVE = {
  name: {
    step: "description_input",
    text: "Please choose an option for the description or enter a new description:",
    keyboard: "description",
  },
  description: ASK_KEYWORDS,
  film: ASK_KEYWORDS,
  teaser: ASK_KEYWORDS,
  keywords: { text: "Update complete! Press to save changes:", keyboard: "save" },
};

async function askDeleteConfirmation(ctx) {
  const contentId = ctx.match[1];
  const content = await findContentById(contentId);
  if (!content) {
    return ctx.answerCbQuery("Content not found.", { show_alert: true });
  }

  ctx.session.step = `awaitingDelete_${contentId}`;
  await ctx.answerCbQuery(`You are about to delete: ${content.name}`);
  await ctx.reply(
    `Please enter "<code>sudo delete ${escapeHtml(content.name)}</code>" to confirm deletion.\nTo cancel the process, type <code>CANCEL</code>`,
    { parse_mode: "HTML" }
  );
}

async function startUpdate(ctx) {
  await ctx.answerCbQuery();
  const contentId = ctx.match[1];
  const content = await getContentById(contentId);
  const isSeries = content instanceof Series;

  ctx.session.step = "name_input";
  ctx.session.targetContentId = contentId;
  ctx.session.isSeriesUpdate = isSeries;
  ctx.session.updateFields = {
    name: content.name,
    description: content.caption,
    movieUrl: isSeries ? null : content.movieUrl,
    teaser: content.teaser,
    keywords: content.keywords,
    fileType: content.fileType,
    size: content.size,
    duration: content.duration,
  };

  await sendUpdateMessage(ctx, "Please choose an option for the name or enter a new name:", contentId, "name", isSeries);
}

async function leaveField(ctx) {
  const [, field, contentId] = ctx.match;
  const { step, text, keyboard } = AFTER_LEAVE[field];
  ctx.session.targetContentId = ctx.session.targetContentId || contentId;
  await ctx.answerCbQuery();
  if (step) {
    ctx.session.step = step;
  } else {
    delete ctx.session.step;
  }
  await sendUpdateMessage(ctx, text, ctx.session.targetContentId, keyboard, ctx.session.isSeriesUpdate);
}

async function saveUpdate(ctx) {
  await ctx.answerCbQuery();
  const content = await getContentById(ctx.match[1]);
  const isSeries = content instanceof Series;
  const fields = ctx.session.updateFields || {};

  content.name = fields.name;
  content.caption = fields.description;
  const optional = isSeries ? ["teaser", "keywords"] : ["teaser", "keywords", "movieUrl", "fileType", "size", "duration"];
  for (const field of optional) {
    content[field] = fields[field] || content[field];
  }
  await content.save();

  await ctx.reply(`${isSeries ? "Series" : "Movie"} "${escapeHtml(content.name)}" updated successfully!`, {
    parse_mode: "HTML",
    reply_markup: { remove_keyboard: true },
  });
  delete ctx.session.step;
  delete ctx.session.updateFields;
  delete ctx.session.targetContentId;
  delete ctx.session.isSeriesUpdate;
}

export default function registerUpdateContent(bot) {
  bot.action(/^delete_([a-f0-9]{24})$/, askDeleteConfirmation);
  bot.action(/^update_([a-f0-9]{24})$/, startUpdate);
  bot.action(/^leave_(name|description|film|teaser|keywords)_([a-f0-9]{24})$/, leaveField);
  bot.action(/^save_([a-f0-9]{24})$/, saveUpdate);
}
