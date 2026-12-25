import { Telegraf } from "telegraf";
import setupActions from "#controllers/actions.js";
import applySession from "#utilities/session.js";
import { userQueue } from "#utilities/userQueue.js";
import { adminNotifier } from "#utilities/admin_notifier.js";

export async function setupBot() {
  const token = process.env.BOT_TOKEN;
  const bot = new Telegraf(token);

  // Handler xatolarini errorBoundary ushlaydi, bu yerga faqat undan tashqaridagilar (session, baza) yetadi.
  // Busiz bitta xato polling'ni, u bilan butun jarayonni to'xtatadi.
  bot.catch(async (err, ctx) => {
    console.error(`❌ Unhandled error (${ctx.updateType}):`, err);
    await adminNotifier(bot, err, ctx, `Unhandled: ${ctx.updateType}`);
  });

  // Await qilinmagan chaqiruvlar xatosi bot.catch'ga yetib bormaydi, Node esa jarayonni yopadi
  process.on("unhandledRejection", (reason) => {
    console.error("❌ Unhandled rejection:", reason);
    const err = reason instanceof Error ? reason : new Error(String(reason));
    adminNotifier(bot, err, null, "Unhandled rejection");
  });

  // Session'dan oldin turishi shart: navbat session o'qilishidan saqlanishigacha davom etadi
  bot.use(userQueue());

  // 💾 Session middlewareni ulash
  await applySession(bot); // handler'lardan oldin bo‘lishi kerak!

  // ⚙️ Harakatlar
  setupActions(bot);

  // 🌐 WebApp data
  bot.on("web_app_data", (ctx) => {
    const data = JSON.parse(ctx.webAppData.data);
    ctx.reply(`Web App’dan ma’lumot: ${JSON.stringify(data)}`);
  });

  return bot;
}
