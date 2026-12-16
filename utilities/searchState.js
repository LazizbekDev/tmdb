import NodeCache from "node-cache";

// Userning oxirgi qidiruvi (AI natijalari ham) — sahifalash shu so'rovni takrorlaydi.
// Session ishlatilmaydi: text handler await qilinmagani uchun kech yozilgan qiymat saqlanmaydi.
export const lastSearch = new NodeCache({ stdTTL: 30 * 60, useClones: false });
