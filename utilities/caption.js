import { escapeHtml } from "#utilities/text.js";

export default function caption(movie, showLink = true) {
    const title = showLink && process.env.BOT_USERNAME
        ? `<a href='https://t.me/${process.env.BOT_USERNAME}?start=${movie._id}'>${escapeHtml(movie.name)}</a>`
        : escapeHtml(movie.name);

    return `
🎞 ️<b>${title}</b>

<b>💾 Size: ${movie.size ?? movie.movieSize}
⏳ Running time: ${movie.duration}</b>

<i>${escapeHtml(movie.caption)}</i>

<blockquote>${escapeHtml(Array.isArray(movie.keywords) ? movie.keywords.join(", ") : movie.keywords)}</blockquote>`;
}
