import http from "node:http";
import https from "node:https";

const TELEGRAM_HOST = "api.telegram.org";
const realRequest = https.request;

// getChatMember javobini soxtalashtiradi. Boshqa har qanday https so'rov xato beradi: test internetga chiqmaydi.
// statuses: userId → "member", "left", ... Ro'yxatda yo'q user uchun Telegram xatosi qaytadi.
export async function fakeTelegramApi() {
  const statuses = new Map();
  const asked = [];

  const server = http.createServer((req, res) => {
    const userId = new URL(req.url, "http://localhost").searchParams.get("user_id");
    asked.push(userId);
    const status = statuses.get(userId);
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(status ? { ok: true, result: { status } } : { ok: false, description: "error" }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  https.request = (url, options) => {
    const { hostname, pathname, search } = new URL(url);
    if (hostname !== TELEGRAM_HOST || !pathname.endsWith("/getChatMember")) {
      throw new Error(`Testda kutilmagan so'rov: ${hostname}`);
    }
    return http.request(`http://127.0.0.1:${server.address().port}${pathname}${search}`, options);
  };

  const stop = () => {
    https.request = realRequest;
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };
  return { statuses, asked, stop };
}

// Handler chaqirgan metodlarni yozib boradigan ctx
export function fakeCtx({ id = 100, data, session = {} } = {}) {
  const calls = [];
  const record = (name) => async (...args) => {
    calls.push({ name, args });
  };
  return {
    from: { id, first_name: "Test" },
    chat: { id },
    botInfo: { username: "test_bot" },
    callbackQuery: data === undefined ? undefined : { data },
    session,
    reply: record("reply"),
    answerCbQuery: record("answerCbQuery"),
    deleteMessage: record("deleteMessage"),
    telegram: { sendMessage: record("sendMessage") },
    calls,
    callsTo: (name) => calls.filter((call) => call.name === name).map((call) => call.args),
  };
}
