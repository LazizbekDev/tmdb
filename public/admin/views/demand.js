import { api } from "../api.js";
import { card, h } from "../dom.js";
import { ago, num } from "../format.js";
import { load, state } from "../router.js";
import { closeSheet, confirmAction, debounce, openSheet, run, toast } from "../ui.js";

function demandSource({ requests, searches }) {
  return [requests && `${requests} kishi so'rov yuborgan`, searches && `${searches} kishi qidirib topmagan`].filter(Boolean).join(", ");
}

function demandSheet(item) {
  let chosen = null;
  const notify = h("input", { type: "checkbox", id: "notify", checked: true });
  const results = h("ul", { class: "list" });
  const save = h("button", { class: "button main", type: "button", disabled: true, onclick: run(async () => {
    const { sent } = await api("/demand/resolve", { key: item.key, status: "added", contentId: chosen.id, notify: notify.checked });
    closeSheet();
    toast(notify.checked && item.requests ? `So'rov yopildi, ${sent} kishiga xabar ketdi` : "So'rov yopildi");
    load();
  }) }, "Avval kontentni tanlang");
  const search = h("input", { id: "catalogSearch", type: "search", placeholder: "Katalogdagi nomi", value: item.title });
  const find = debounce(async () => {
    const found = await api(`/catalog?q=${encodeURIComponent(search.value)}`).catch(() => []);
    results.replaceChildren(...(found.length ? found.map((title) => h("li", {}, h("button", { class: "row", type: "button", onclick: () => {
      chosen = title;
      save.disabled = false;
      save.textContent = `"${title.name}" bilan yopish`;
    } }, h("div", {}, h("b", {}, title.name), h("span", { class: "note" }, title.type === "movie" ? "Film" : "Serial"))))) : [h("li", { class: "row note" }, "Katalogda topilmadi. Avval botda qo'shing, keyin shu yerda yoping.")]));
  });
  search.addEventListener("input", find);

  openSheet(item.title,
    h("p", { class: "note" }, `${demandSource(item)}. Oxirgisi ${ago(item.lastAt)}.`),
    h("h3", {}, "Kontent qo'shildimi?"),
    h("label", { class: "field" }, "Katalogdan toping", search),
    results,
    item.requests > 0 && h("label", { class: "check" }, notify, `So'rov yuborgan ${item.requests} kishiga xabar berish`),
    h("div", { class: "buttons" }, save,
      h("button", { class: "button danger", type: "button", onclick: run(async () => {
        if (!(await confirmAction(`"${item.title}" qo'shilmaydi deb yopilsinmi? Userlarga xabar ketmaydi.`))) { return; }
        await api("/demand/resolve", { key: item.key, status: "rejected" });
        closeSheet();
        toast("So'rov rad etildi");
        load();
      }) }, "Qo'shilmaydi"))
  );
  find();
}

export function demandView({ total, items }) {
  if (!items.length) {
    return [card("Ochiq so'rov yo'q", `Oxirgi ${state.days} kunda hech kim yo'q kontentni so'ramagan yoki qidirmagan.`)];
  }
  const repeated = items.filter((item) => item.users >= 2).length;
  return [
    card(repeated ? `${repeated} ta nomni bir necha kishi kutmoqda` : `${total} ta nom so'ralgan`,
      "Nechta odam kutayotgani bo'yicha tartiblangan. Yopish uchun ustiga bosing.",
      h("ul", { class: "list" }, items.map((item) => h("li", {}, h("button", { class: "row", type: "button", onclick: () => demandSheet(item) },
        h("div", {}, h("b", {}, item.title), h("span", { class: "note" }, `${demandSource(item)}, ${ago(item.lastAt)}`)),
        h("span", { class: "figure" }, num(item.users), h("span", { class: "note" }, " kishi")),
        h("span", { class: "chevron" })))))
    ),
    total > items.length && h("p", { class: "note" }, `Jami ${total} ta, eng ko'p so'ralgan ${items.length} tasi ko'rsatildi.`),
    h("p", { class: "note" }, "Botga yozib topilmagan nomlar ham hisobga olinadi. Inline qidiruv kirmaydi, u har bir harfda ishlaydi."),
  ];
}
