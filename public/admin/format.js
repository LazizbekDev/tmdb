const MONTHS = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"];
const TZ = "Asia/Tashkent";

export const num = (value) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
export const dayLabel = (key) => `${Number(key.slice(8))}-${MONTHS[Number(key.slice(5, 7)) - 1]}`;
const localDay = (value) => new Date(value).toLocaleDateString("en-CA", { timeZone: TZ });
const localTime = (value) => new Date(value).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
export const dateTime = (value) => `${dayLabel(localDay(value))}, ${localTime(value)}`;
export const dateLabel = (value) => `${dayLabel(localDay(value))} ${localDay(value).slice(0, 4)}`;

export function ago(value) {
  const hours = Math.floor((Date.now() - new Date(value)) / 3600000);
  if (hours < 1) { return "hozirgina"; }
  return hours < 24 ? `${hours} soat oldin` : `${Math.floor(hours / 24)} kun oldin`;
}
