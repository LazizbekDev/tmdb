import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";

// utils/updateUtils.js
export async function getContentById(contentId) {
  if (!contentId || contentId === 'undefined') {
    throw new Error("Invalid content ID.");
  }
  let content = await Movie.findById(contentId);
  if (!content) {
    content = await Series.findById(contentId);
  }
  if (!content) {
    throw new Error("Content not found.");
  }
  return content;
}

export function getUpdateKeyboard(contentId, step, isSeries = false) {
  const rows = [];

  if (step === "name") {
    rows.push([
      { text: "Leave current name", callback_data: `leave_name_${contentId}` },
    ]);
  }

  if (step === "description") {
    rows.push([
      { text: "Leave current description", callback_data: `leave_description_${contentId}` },
    ]);
  }

  if (step === "film") {
    rows.push([
      {
        text: isSeries ? "Leave current episodes" : "Leave current film",
        callback_data: `leave_film_${contentId}`,
      },
    ]);
  }

  if (step === "teaser") {
    rows.push([
      {
        text: "Leave current teaser",
        callback_data: `leave_teaser_${contentId}`,
      },
    ]);
  }

  if (step === "keywords") {
    rows.push([
      {
        text: "Leave current keywords",
        callback_data: `leave_keywords_${contentId}`,
      },
    ]);
  }

  if (step === "save") {
    rows.push([
      { text: isSeries ? "Save series" : "Save film", callback_data: `save_${contentId}` },
    ]);
    if (!isSeries) {
      rows.push([
        { text: "Link sequel", callback_data: `link_ask_${contentId}` },
        { text: "Unlink", callback_data: `unlink_movie_${contentId}` },
      ]);
    }
  }

  if (isSeries) {
    rows.push([
      { text: "Add a new episode", callback_data: `add_episode_${contentId}` },
      { text: "Manage episodes", callback_data: `manage_episodes_${contentId}` },
    ]);
  }

  return {
    inline_keyboard: rows,
  };
}

export async function sendUpdateMessage(ctx, message, contentId, step, isSeries = false) {
  await ctx.reply(message, {
    reply_markup: getUpdateKeyboard(contentId, step, isSeries),
  });
}
