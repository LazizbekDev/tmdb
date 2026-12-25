import crypto from "crypto";

const INIT_DATA_MAX_AGE_SEC = 24 * 60 * 60;

const isLocalDev = (req) =>
  process.env.NODE_ENV === "development" &&
  (req.ip === "::1" || req.ip === "127.0.0.1" || req.ip.startsWith("192.168."));

// Imzo to'g'ri va muddati o'tmagan bo'lsa Telegram userini, aks holda null qaytaradi
function verifyInitData(initData) {
  const params = new URLSearchParams(initData);
  const hash = Buffer.from(params.get("hash") || "", "hex");
  params.delete("hash");

  const dataCheckString = [...params]
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join("\n");
  const secretKey = crypto.createHmac("sha256", "WebAppData").update(process.env.BOT_TOKEN).digest();
  const expected = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest();

  if (hash.length !== expected.length || !crypto.timingSafeEqual(hash, expected)) {
    return null;
  }
  const ageSec = Date.now() / 1000 - Number(params.get("auth_date"));
  if (!(ageSec < INIT_DATA_MAX_AGE_SEC)) {
    return null;
  }
  return JSON.parse(params.get("user"));
}

export function isAdminRequest(req) {
  if (isLocalDev(req)) {
    return true;
  }
  const initData = req.headers["telegram-init-data"];
  if (!initData) {
    return false;
  }
  try {
    return verifyInitData(initData)?.id === parseInt(process.env.ADMIN_ID, 10);
  } catch (err) {
    console.error("initData tekshiruvida xato:", err.message);
    return false;
  }
}

export const checkAdmin = (req, res, next) => {
  if (!req.headers["telegram-init-data"] && !isLocalDev(req)) {
    return res.status(401).json({ error: "Telegram initData topilmadi" });
  }
  if (!isAdminRequest(req)) {
    return res.status(403).json({ error: "Admin ruxsati yo‘q yoki sessiya eskirgan. Panelni qayta oching." });
  }
  next();
};
