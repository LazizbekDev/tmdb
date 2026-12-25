import NodeCache from "node-cache";
import { escapeHtml } from "#utilities/text.js";

// Tarmoq xatosi matnida tokenli Telegram havolasi bo'lishi mumkin
const hideToken = (text) => String(text).replaceAll(process.env.BOT_TOKEN, "***");

// Bitta nosozlik yuzlab userda chiqishi mumkin: bir xil xato adminga soatiga bir marta boradi.
// Server log'iga har biri yoziladi.
const REPEAT_INTERVAL_MS = 60 * 60 * 1000;
const recentErrors = new NodeCache({ stdTTL: 24 * 60 * 60, useClones: false });

// ID va raqamlar farq qilsa ham bu o'sha xato
const errorKey = (error, location) => `${location}\n${error.message || error}`.replace(/[a-f0-9]{24}|\d+/g, "#");

export const adminNotifier = async (bot, error, ctx, location = "Unknown") => {
    const key = errorKey(error, location);
    const previous = recentErrors.get(key);
    if (previous && Date.now() - previous.sentAt < REPEAT_INTERVAL_MS) {
        previous.skipped += 1;
        return;
    }
    // Yuborishdan oldin yoziladi: bir vaqtda kelgan bir xil xatolar ham bitta xabar bo'ladi
    recentErrors.set(key, { sentAt: Date.now(), skipped: 0 });

    const adminId = process.env.ADMIN_ID;
    const user = ctx?.from;
    const userInfo = user ? `👤 <b>${escapeHtml(user.first_name)}</b> (ID: <code>${user.id}</code>)` : "👤 Unknown user";

    const message = `
🚨 <b>Error in ${escapeHtml(location)}</b>
${userInfo}${previous?.skipped ? `\n🔁 Oldingi xabardan keyin yana ${previous.skipped} marta takrorlangan` : ""}

🧱 <b>Error:</b>
<code>${escapeHtml(hideToken(error.message || error).slice(0, 500))}</code>

🪵 <b>Stack:</b>
<code>${escapeHtml(hideToken(error.stack || "No stack").slice(0, 1000))}</code>
`.trim();

    try {
        await bot.telegram.sendMessage(adminId, message, { parse_mode: "HTML" });
    } catch (adminNotifyErr) {
        // Admin buni ko'rmadi: keyingi xuddi shunday xato yana yuborib ko'riladi
        recentErrors.del(key);
        console.error("❌ Failed to notify admin:", adminNotifyErr);
    }
};
