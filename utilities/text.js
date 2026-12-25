export const escapeHtml = (text = "") =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// "#C++" kabi matn regex ichida qoida emas, oddiy matn bo'lib qoladi
export const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Telegram ba'zi chegaralarni belgida emas, baytda o'lchaydi: kirill harfi 2, emoji 4 bayt.
// Iloji bo'lsa oxirgi butun so'zda to'xtaydi.
export function truncateBytes(text, maxBytes) {
  if (Buffer.byteLength(text) <= maxBytes) {
    return text;
  }
  let cut = "";
  let size = 0;
  for (const char of text) {
    size += Buffer.byteLength(char);
    if (size > maxBytes) {
      break;
    }
    cut += char;
  }
  const lastSpace = cut.lastIndexOf(" ");
  return lastSpace > 0 && text[cut.length] !== " " ? cut.slice(0, lastSpace) : cut;
}

// "Dune 2!" va "dune  2" bitta so'rov hisoblanadi. cleanText'dan farqi: kirill harflari saqlanadi.
export const normalizeQuery = (text = "") =>
  String(text)
    .toLowerCase()
    .replace(/['’‘`ʻʼ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .slice(0, 100);
