export const escapeHtml = (text = "") =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// "#C++" kabi matn regex ichida qoida emas, oddiy matn bo'lib qoladi
export const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// "Dune 2!" va "dune  2" bitta so'rov hisoblanadi. cleanText'dan farqi: kirill harflari saqlanadi.
export const normalizeQuery = (text = "") =>
  String(text)
    .toLowerCase()
    .replace(/['’‘`ʻʼ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .slice(0, 100);
