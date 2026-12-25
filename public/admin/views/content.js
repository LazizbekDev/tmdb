import { api } from "../api.js";
import { bars } from "../charts.js";
import { card, empty, h } from "../dom.js";
import { dateLabel, dateTime, num } from "../format.js";
import { load, state } from "../router.js";
import { closeSheet, confirmAction, openSheet, run, toast } from "../ui.js";

const KIND = { movie: "Film", series: "Serial" };

function titleSheet(title) {
  const when = h("input", { id: "publishAt", type: "datetime-local" });
  const schedule = (body, message, question) => run(async () => {
    if (question && !(await confirmAction(question))) { return; }
    await api(`/content/${title.id}/schedule`, body());
    closeSheet();
    toast(message);
    load();
  });
  const waiting = title.publishAt && !title.postedAt;

  openSheet(title.name,
    h("p", { class: "note" }, `${KIND[title.type]}, ${dateLabel(title.addedAt)} da qo'shilgan`),
    h("dl", { class: "facts" }, [
      [`Ochilgan, ${state.days} kun`, title.opens], ["Jami ochilgan", title.views],
      ["Saqlab qo'yganlar", title.saves],
      ["Yoqtirganlar", title.likes], ["\"Menga emas\" deganlar", title.rejects],
    ].map(([term, value]) => h("div", {}, h("dt", {}, term), h("dd", {}, num(value))))),
    !title.hasTeaser && h("p", { class: "note" }, "Teaser yo'q: haftalik tavsiyaga chiqmaydi, kanalga asosiy video yuboriladi."),
    h("h3", {}, waiting ? `Kanalga chiqadi: ${dateTime(title.publishAt)}` : title.postedAt ? `Kanalga chiqqan: ${dateTime(title.postedAt)}` : "Kanalga chiqarish"),
    h("label", { class: "field" }, "Vaqt (Toshkent)", when),
    h("div", { class: "buttons" },
      h("button", { class: "button main", type: "button", onclick: run(async (event) => {
        if (!when.value) { throw new Error("Avval vaqtni tanlang."); }
        await schedule(() => ({ action: "at", at: when.value.replace("T", " ") }), "Post rejalashtirildi")(event);
      }) }, "Shu vaqtga qo'yish"),
      h("button", { class: "button", type: "button", onclick: schedule(() => ({ action: "now" }), "Post bir daqiqa ichida chiqadi", `"${title.name}" hozir kanalga chiqarilsinmi?`) }, "Hozir chiqarish"),
      waiting && h("button", { class: "button danger", type: "button", onclick: schedule(() => ({ action: "cancel" }), "Post bekor qilindi", "Rejalashtirilgan post bekor qilinsinmi?") }, "Bekor qilish")
    )
  );
}

const titleRow = (title, note, figure) =>
  h("li", {}, h("button", { class: "row", type: "button", onclick: () => titleSheet(title) },
    h("div", {}, h("b", {}, title.name), h("span", { class: "note" }, note)),
    figure && h("span", { class: "figure" }, figure),
    h("span", { class: "chevron" })));

const inlineDelta = (change) => (change === null ? "" : `, ${change > 0 ? "+" : ""}${change}%`);

export function contentView(data) {
  const { top, asleep, liked, rejected, queue, genres, noTeaser } = data;
  // Teng natijada g'olib e'lon qilinmaydi
  const best = genres[0]?.perTitle > (genres[1]?.perTitle || 0) ? genres[0] : null;
  const list = (items) => h("ul", { class: "list" }, items);
  return [
    queue.length > 0 && card("Kanal navbati", null, list(queue.map((title) =>
      titleRow(title, new Date(title.publishAt) < Date.now() - 300000 ? `Chiqmay qoldi, ${dateTime(title.publishAt)} da chiqishi kerak edi` : `${dateTime(title.publishAt)} da chiqadi`)))),
    h("div", { class: "columns" },
      card("Eng ko'p ochilganlar", `Oxirgi ${data.days} kun, oldingi davrga nisbatan o'zgarish bilan.`,
        top.length ? list(top.map((title) => titleRow(title, `${KIND[title.type]}${inlineDelta(title.change)}`, num(title.opens)))) : empty("Bu davrda hech narsa ochilmagan.")),
      card(best ? `${best.genre} eng ko'p ochiladigan janr` : "Janrlar samarasi", "Bitta kontentga o'rtacha nechta ochish to'g'ri kelgani. Raqami yuqori janrdan ko'proq qo'shish foydali.",
        genres.length ? bars(genres.map((row) => ({ label: row.genre, value: row.perTitle, note: `(${num(row.titles)} ta kontent)` }))) : empty("Kamida 3 ta kontenti bor janr topilmadi."))
    ),
    h("div", { class: "columns" },
      card(`${num(asleep.count)} ta kontent umuman ochilmagan`, `Jami ${num(data.total)} tadan, oxirgi ${data.days} kunda. Quyida ilgari mashhur bo'lganlari: kanalga qayta chiqarib ko'ring.`,
        asleep.items.length > 0 && list(asleep.items.map((title) => titleRow(title, `Jami ${num(title.views)} marta ochilgan`)))),
      liked.length > 0 && card("Ko'pchilikka yoqqan", "\"Liked\" bosganlar soni, butun davr uchun.",
        list(liked.map((title) => titleRow(title, KIND[title.type], num(title.likes))))),
      rejected.length > 0 && card("Ko'pchilikka yoqmagan", "\"Not for me\" bosganlar soni, butun davr uchun.",
        list(rejected.map((title) => titleRow(title, KIND[title.type], num(title.rejects))))),
      noTeaser.length > 0 && card(`${num(data.noTeaserCount)} ta kontentda teaser yo'q`, "Haftalik tavsiyaga chiqmaydi. Teaserni botdagi Update tugmasi orqali qo'shing.",
        list(noTeaser.map((title) => titleRow(title, `Jami ${num(title.views)} marta ochilgan`))))
    ),
  ];
}
