const TZ_OFFSET = "+05:00"; // Asia/Tashkent (no DST)

const pad = (n) => String(n).padStart(2, "0");

export function tashkentParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tashkent",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(date).filter((p) => p.type !== "literal").map((p) => [p.type, p.value])
  );
  return {
    year: parseInt(parts.year, 10),
    month: parseInt(parts.month, 10),
    day: parseInt(parts.day, 10),
    hour: parseInt(parts.hour, 10),
    minute: parseInt(parts.minute, 10),
  };
}

export function makeTashkentDate(year, month, day, hour, minute) {
  return new Date(`${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00${TZ_OFFSET}`);
}

// Mavjud bo'lmagan sana uchun null: JS 31.02 ni xatosiz 3-martga o'tkazib yuboradi
function existingTashkentDate(year, month, day, hour, minute) {
  const date = makeTashkentDate(year, month, day, hour, minute);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const parts = tashkentParts(date);
  return parts.month === month && parts.day === day ? date : null;
}

export function addTashkentDays(parts, days) {
  const utc = Date.UTC(parts.year, parts.month - 1, parts.day + days);
  const shifted = new Date(utc);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

export function tomorrowAt(hour, minute) {
  const now = tashkentParts();
  const next = addTashkentDays(now, 1);
  return makeTashkentDate(next.year, next.month, next.day, hour, minute);
}

export function formatPublishAt(date) {
  const p = tashkentParts(date);
  return `${pad(p.day)}.${pad(p.month)}.${p.year} ${pad(p.hour)}:${pad(p.minute)}`;
}

/**
 * Parses admin datetime input in Asia/Tashkent.
 * Supports: "18:00", "ertaga 18:00", "18.08 18:00", "18.08.2026 18:00", "2026-08-18 18:00"
 */
export function parseScheduleInput(raw, now = new Date()) {
  const text = String(raw || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!text) {
    return null;
  }

  const current = tashkentParts(now);
  const isTomorrow = text.startsWith("ertaga ");
  const rest = isTomorrow ? text.slice("ertaga ".length) : text;

  const timeOnly = rest.match(/^(\d{1,2}):(\d{2})$/);
  if (timeOnly) {
    const hour = parseInt(timeOnly[1], 10);
    const minute = parseInt(timeOnly[2], 10);
    if (hour > 23 || minute > 59) {
      return null;
    }
    if (isTomorrow) {
      return tomorrowAt(hour, minute);
    }
    let candidate = makeTashkentDate(current.year, current.month, current.day, hour, minute);
    if (candidate.getTime() <= now.getTime()) {
      const next = addTashkentDays(current, 1);
      candidate = makeTashkentDate(next.year, next.month, next.day, hour, minute);
    }
    return candidate;
  }

  const iso = rest.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ t](\d{1,2}):(\d{2}))?$/);
  if (iso) {
    const hour = iso[4] !== undefined ? parseInt(iso[4], 10) : 18;
    const minute = iso[5] !== undefined ? parseInt(iso[5], 10) : 0;
    if (hour > 23 || minute > 59) {
      return null;
    }
    return existingTashkentDate(parseInt(iso[1], 10), parseInt(iso[2], 10), parseInt(iso[3], 10), hour, minute);
  }

  const dotted = rest.match(/^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?(?:[ t](\d{1,2}):(\d{2}))?$/);
  if (dotted) {
    const day = parseInt(dotted[1], 10);
    const month = parseInt(dotted[2], 10);
    const year = dotted[3] ? parseInt(dotted[3], 10) : current.year;
    const hour = dotted[4] !== undefined ? parseInt(dotted[4], 10) : 18;
    const minute = dotted[5] !== undefined ? parseInt(dotted[5], 10) : 0;
    if (hour > 23 || minute > 59) {
      return null;
    }
    const candidate = existingTashkentDate(year, month, day, hour, minute);
    // Yil yozilmagan: bu yil o'tib ketgan yoki yo'q sana (29.02) keyingi yildan olinadi
    if (!dotted[3] && !(candidate?.getTime() > now.getTime())) {
      return existingTashkentDate(year + 1, month, day, hour, minute);
    }
    return candidate;
  }

  return null;
}
