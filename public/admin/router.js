import { api } from "./api.js";
import { $, card, h } from "./dom.js";

const TABS = { overview: "Holat", demand: "Talab", content: "Kontent", people: "Odamlar" };

export const state = { tab: "overview", days: 30, metric: "active", request: 0 };

// Bo'limlar o'zi load() ni chaqiradi. Aylanma import bo'lmasligi uchun ularni app.js beradi.
let views = {};
export const setViews = (next) => { views = next; };

export async function load() {
  const request = ++state.request;
  const view = $("view");
  view.classList.add("loading");
  if (!view.childElementCount) {
    view.replaceChildren(h("p", { class: "empty" }, "Yuklanmoqda…"));
  }
  let content;
  try {
    const data = await api(`/${state.tab}?days=${state.days}`);
    content = views[state.tab](data);
  } catch (error) {
    content = [card("Ma'lumot ochilmadi", error.message, h("div", { class: "buttons" }, h("button", { class: "button main", type: "button", onclick: load }, "Qayta yuklash")))];
  }
  // Bu orada boshqa bo'lim yoki davr tanlangan bo'lsa, eski javob tashlanadi
  if (request === state.request) {
    view.replaceChildren(...content.filter(Boolean));
    view.classList.remove("loading");
  }
}

export function sync() {
  $("title").textContent = TABS[state.tab];
  document.querySelectorAll("[data-tab]").forEach((button) =>
    button.dataset.tab === state.tab ? button.setAttribute("aria-current", "page") : button.removeAttribute("aria-current"));
  document.querySelectorAll("[data-days]").forEach((button) => button.setAttribute("aria-pressed", String(Number(button.dataset.days) === state.days)));
}

export function openTab(tab) {
  state.tab = tab;
  sync();
  window.scrollTo(0, 0);
  load();
}
