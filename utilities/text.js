export const escapeHtml = (text = "") =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// "Dune 2!" va "dune  2" bitta so'rov hisoblanadi. cleanText'dan farqi: kirill harflari saqlanadi.
export const normalizeQuery = (text = "") =>
  String(text)
    .toLowerCase()
    .replace(/['’‘`ʻʼ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .slice(0, 100);
