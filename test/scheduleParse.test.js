import "./helpers/env.js";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import {
  addTashkentDays,
  formatPublishAt,
  makeTashkentDate,
  parseScheduleInput,
  tashkentParts,
  tomorrowAt,
} from "#utilities/scheduleParse.js";

// Toshkentda 2026-08-10 12:00
const NOW = new Date("2026-08-10T07:00:00Z");
const parse = (text, now = NOW) => parseScheduleInput(text, now)?.toISOString() ?? null;

describe("Toshkent vaqti", () => {
  it("UTC'dagi kech soat Toshkentda ertangi kun", () => {
    assert.deepEqual(tashkentParts(new Date("2026-12-31T19:05:00Z")), {
      year: 2027, month: 1, day: 1, hour: 0, minute: 5,
    });
  });

  it("makeTashkentDate va tashkentParts bir-biriga teskari", () => {
    const date = makeTashkentDate(2026, 3, 7, 4, 9);
    assert.equal(date.toISOString(), "2026-03-06T23:09:00.000Z");
    assert.deepEqual(tashkentParts(date), { year: 2026, month: 3, day: 7, hour: 4, minute: 9 });
  });

  it("kun qo'shish oy, yil va kabisa chegarasidan o'tadi", () => {
    assert.deepEqual(addTashkentDays({ year: 2026, month: 12, day: 31 }, 1), { year: 2027, month: 1, day: 1 });
    assert.deepEqual(addTashkentDays({ year: 2028, month: 2, day: 28 }, 1), { year: 2028, month: 2, day: 29 });
    assert.deepEqual(addTashkentDays({ year: 2026, month: 2, day: 28 }, 1), { year: 2026, month: 3, day: 1 });
  });

  it("formatPublishAt Toshkent vaqtini ko'rsatadi", () => {
    assert.equal(formatPublishAt(new Date("2026-08-09T20:05:00Z")), "10.08.2026 01:05");
  });
});

describe("parseScheduleInput", () => {
  it("faqat soat: kelmagan bo'lsa bugun, o'tgan yoki ayni vaqt bo'lsa ertaga", () => {
    assert.equal(parse("18:00"), "2026-08-10T13:00:00.000Z");
    assert.equal(parse("9:30"), "2026-08-11T04:30:00.000Z");
    assert.equal(parse("12:00"), "2026-08-11T07:00:00.000Z");
  });

  it("kun UTC emas, Toshkent bo'yicha olinadi", () => {
    // UTC'da hali 10-avgust, Toshkentda 11-avgust 01:00
    assert.equal(parse("18:00", new Date("2026-08-10T20:00:00Z")), "2026-08-11T13:00:00.000Z");
  });

  it("yilsiz sana: o'tgan bo'lsa keyingi yil", () => {
    assert.equal(parse("18.08 18:00"), "2026-08-18T13:00:00.000Z");
    assert.equal(parse("01.02 18:00"), "2027-02-01T13:00:00.000Z");
  });

  it("yil berilgan sana o'zgartirilmaydi, o'tgan bo'lsa ham", () => {
    assert.equal(parse("18.08.2027 09:05"), "2027-08-18T04:05:00.000Z");
    assert.equal(parse("01.02.2026 18:00"), "2026-02-01T13:00:00.000Z");
    assert.equal(parse("2026-08-18 18:00"), "2026-08-18T13:00:00.000Z");
    assert.equal(parse("2026-08-18T18:00"), "2026-08-18T13:00:00.000Z");
  });

  it("soat berilmasa 18:00", () => {
    assert.equal(parse("18.08"), "2026-08-18T13:00:00.000Z");
    assert.equal(parse("2026-08-18"), "2026-08-18T13:00:00.000Z");
  });

  it("noto'g'ri matn null qaytaradi", () => {
    const wrong = ["", "   ", null, undefined, "salom", "24:00", "18:60", "18", "18.13 18:00", "32.08 18:00",
      "00.08 18:00", "18.08 25:00", "2026-08-18 24:00", "ertaga", "ertaga 25:00", "18:00 ertaga"];
    for (const text of wrong) {
      assert.equal(parse(text), null, `"${text}"`);
    }
  });

  it("mavjud bo'lmagan sana null qaytaradi", () => {
    const wrong = ["31.02 18:00", "31.02.2027 18:00", "31.04.2027 18:00", "29.02.2027", "2027-02-29 18:00",
      "2027-13-45 18:00", "2027-00-10", "2027-01-00"];
    for (const text of wrong) {
      assert.equal(parseScheduleInput(text, NOW), null, `"${text}"`);
    }
  });

  it("29-fevral faqat kabisa yilida qabul qilinadi", () => {
    assert.equal(parse("29.02.2028 18:00"), "2028-02-29T13:00:00.000Z");
    assert.equal(parse("2028-02-29 00:30"), "2028-02-28T19:30:00.000Z");
    // Yilsiz: bu yil yoki keyingi yil kabisa bo'lsagina
    assert.equal(parse("29.02 18:00", new Date("2027-12-01T07:00:00Z")), "2028-02-29T13:00:00.000Z");
    assert.equal(parse("29.02 18:00"), null);
  });
});

describe("ertaga", () => {
  beforeEach(() => mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-31T07:00:00Z") }));
  afterEach(() => mock.timers.reset());

  it("tomorrowAt yil chegarasidan o'tadi", () => {
    assert.equal(tomorrowAt(18, 0).toISOString(), "2027-01-01T13:00:00.000Z");
  });

  it("'ertaga 18:00' katta harf va ortiqcha bo'shliq bilan ham ishlaydi", () => {
    assert.equal(parse("ertaga 18:00", new Date()), "2027-01-01T13:00:00.000Z");
    assert.equal(parse("  Ertaga   9:05 ", new Date()), "2027-01-01T04:05:00.000Z");
  });
});
