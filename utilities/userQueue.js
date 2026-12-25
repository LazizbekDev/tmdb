import { sessionKey } from "#utilities/session.js";

// Telegraf'ning 90 soniyalik chegarasidan kam: osilib qolgan bitta ish userni butunlay to'xtatib qo'ymasin
const MAX_WAIT_MS = 60 * 1000;

const lastTask = new Map();

function waitFor(task, maxWaitMs) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, maxWaitMs);
  });
  return Promise.race([task, timeout]).finally(() => clearTimeout(timer));
}

// Bitta session yangilanishlarini kelgan tartibida, bittalab o'tkazadi. Boshqa userlar kutmaydi.
// Aks holda birdaniga yuborilgan videolar session'ni parallel o'qib, bir-birini ustidan yozadi.
export const userQueue = (maxWaitMs = MAX_WAIT_MS) => async (ctx, next) => {
  const key = sessionKey(ctx);
  if (!key) {
    return next();
  }

  const previous = lastTask.get(key);
  const current = previous ? waitFor(previous, maxWaitMs).then(() => next()) : next();
  // Navbatdagi ish oldingisining xatosidan qat'i nazar boshlanadi
  const settled = current.catch(() => {});
  lastTask.set(key, settled);

  try {
    await current;
  } finally {
    if (lastTask.get(key) === settled) {
      lastTask.delete(key);
    }
  }
};
