import https from "node:https";
import { Telegram, TelegramError } from "telegraf";

const realRequest = https.request;

// getChatMember javobini soxtalashtiradi. Boshqa har qanday so'rov xato beradi: test internetga chiqmaydi.
// methods: boshqa Telegram metodlari uchun javob, masalan { sendVideo: (payload) => ... }.
// statuses: userId → "member", "left", ... Ro'yxatda yo'q user uchun Telegram xatosi qaytadi.
export function fakeTelegramApi({ methods = {} } = {}) {
  const statuses = new Map();
  const asked = [];

  https.request = (url) => {
    throw new Error(`Testda kutilmagan so'rov: ${url?.hostname ?? url}`);
  };
  Telegram.prototype.callApi = async (method, payload) => {
    if (methods[method]) {
      return methods[method](payload);
    }
    if (method !== "getChatMember") {
      throw new Error(`Testda kutilmagan Telegram metodi: ${method}`);
    }
    const userId = String(payload.user_id);
    asked.push(userId);
    const status = statuses.get(userId);
    if (!status) {
      throw new TelegramError({ error_code: 400, description: "Bad Request: user not found" });
    }
    return { status };
  };

  // callApi ota klassdan keladi: ustiga yozilgani o'chirilsa, asli qaytadi
  const stop = () => {
    https.request = realRequest;
    delete Telegram.prototype.callApi;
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
