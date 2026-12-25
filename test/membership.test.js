import "./helpers/env.js";
import assert from "node:assert/strict";
import https from "node:https";
import { afterEach, beforeEach, describe, it } from "node:test";
import { inspect } from "node:util";
import { checkUserMembership, fetchMembership, isMemberStatus, setMembershipCache } from "#controllers/start.js";
import { fakeTelegramApi } from "./helpers/telegram.js";

const realRequest = https.request;

describe("kanal a'zoligi", () => {
  let api;
  // A'zolik keshlanadi, shuning uchun har testda yangi ID
  let id = 20000;

  beforeEach(() => {
    api = fakeTelegramApi();
    id += 1;
  });
  afterEach(() => api.stop());

  it("cheklangan user faqat kanalda bo'lsa a'zo", () => {
    assert.equal(isMemberStatus({ status: "restricted", is_member: true }), true);
    assert.equal(isMemberStatus({ status: "restricted", is_member: false }), false);
    assert.equal(isMemberStatus(undefined), false);
  });

  it("holatlar to'g'ri ajratiladi", async () => {
    const expected = { member: true, administrator: true, creator: true, left: false, kicked: false };
    for (const [status, isMember] of Object.entries(expected)) {
      id += 1;
      api.statuses.set(String(id), status);
      assert.equal(await fetchMembership(id), isMember, status);
    }
  });

  it("Telegram rad etsa null: a'zo deb ham, chiqib ketgan deb ham hisoblanmaydi", async () => {
    assert.equal(await fetchMembership(id), null);
    assert.equal(await checkUserMembership(id), false);
  });

  it("a'zolik keshlanadi, a'zo emaslik keshlanmaydi", async () => {
    api.statuses.set(String(id), "left");
    assert.equal(await fetchMembership(id), false);
    api.statuses.set(String(id), "member");
    assert.equal(await fetchMembership(String(id)), true);
    assert.equal(await fetchMembership(id), true);
    assert.equal(api.asked.length, 2);

    setMembershipCache(id, false);
    api.statuses.set(String(id), "left");
    assert.equal(await fetchMembership(id), false);
  });

  it("tarmoq xatosi yuqoriga chiqadi, ichida token bo'lmaydi", async (t) => {
    api.stop(); // haqiqiy mijoz kerak, ulanish esa sun'iy ravishda uziladi
    t.mock.method(https, "request", (options) =>
      realRequest({ ...options, host: "127.0.0.1", hostname: "127.0.0.1", port: 1, agent: undefined })
    );
    await assert.rejects(fetchMembership(id), (error) => {
      assert.match(error.message, /getChatMember failed/);
      assert.ok(!inspect(error).includes(process.env.BOT_TOKEN));
      return true;
    });
  });
});
