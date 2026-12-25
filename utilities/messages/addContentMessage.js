export const cancelKeyboard = {
  inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add" }]],
};

export const skipTeaserKeyboard = (callbackData) => ({
  inline_keyboard: [[{ text: "⏭ Skip Teaser", callback_data: callbackData }]],
});

export const aiDetailsText = ({ name, caption, keywords }) =>
  `AI generated details:\n\nName: ${name}\nCaption: ${caption}\nKeywords: ${keywords.join(", ")}`;
