import mongoose from "mongoose";
import { addTashkentDays, makeTashkentDate, tashkentParts } from "#utilities/scheduleParse.js";

export const TZ = "Asia/Tashkent";
export const ALLOWED_DAYS = [7, 30, 90];
const DAY_MS = 24 * 60 * 60 * 1000;

export const parseDays = (value) => {
  const days = parseInt(value, 10);
  return ALLOWED_DAYS.includes(days) ? days : 30;
};

const pad = (n) => String(n).padStart(2, "0");
const keyOf = ({ year, month, day }) => `${year}-${pad(month)}-${pad(day)}`;

export const dayKey = (date) => keyOf(tashkentParts(date));

// Joriy davr bugun bilan birga N kun. Oldingi davr xuddi shu uzunlikda, N kun oldinga surilgan:
// bugun hali tugamagani taqqoslashni buzmaydi.
export function getPeriod(days, now = new Date()) {
  const today = tashkentParts(now);
  const first = addTashkentDays(today, 1 - days);
  const start = makeTashkentDate(first.year, first.month, first.day, 0, 0);
  const keys = (offset) =>
    Array.from({ length: days }, (_, i) => keyOf(addTashkentDays(today, 1 - days + i - offset)));

  return {
    days,
    start,
    end: now,
    prevStart: new Date(start.getTime() - days * DAY_MS),
    prevEnd: new Date(now.getTime() - days * DAY_MS),
    dayKeys: keys(0),
    prevDayKeys: keys(days),
  };
}

export const objectIdAt = (date) =>
  mongoose.Types.ObjectId.createFromTime(Math.floor(date.getTime() / 1000));

// Oldingi qiymat juda kichik bo'lsa foiz chalg'itadi
export const change = (current, previous) =>
  previous >= 5 ? Math.round(((current - previous) / previous) * 100) : null;

export const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

// Adminning o'z ochishlari statistikaga kirmaydi
export const notAdmin = () => ({ $ne: String(process.env.ADMIN_ID) });
