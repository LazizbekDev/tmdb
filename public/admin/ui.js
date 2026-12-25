import { $, h, tg } from "./dom.js";

let toastTimer;
export function toast(text) {
  $("toast").textContent = text;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 3500);
}

export const confirmAction = (text) =>
  new Promise((resolve) => {
    if (tg?.initData && tg.isVersionAtLeast?.("6.2")) {
      tg.showConfirm(text, resolve);
    } else {
      resolve(window.confirm(text));
    }
  });

// Tugma bosilganda: takror bosishni to'xtatadi, xatoni ko'rsatadi
export const run = (work) => async (event) => {
  event?.preventDefault?.();
  const button = event?.submitter || event?.currentTarget;
  if (button) { button.disabled = true; }
  try {
    await work(event);
  } catch (error) {
    toast(error.message);
  } finally {
    if (button) { button.disabled = false; }
  }
};

export function debounce(work, delay = 300) {
  let timer;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(work, delay);
  };
}

const sheet = $("sheet");
export const closeSheet = () => sheet.close();
export function openSheet(title, ...children) {
  $("sheetBody").replaceChildren(
    h("div", { class: "sheet-head" }, h("h2", {}, title), h("button", { class: "close", type: "button", "aria-label": "Yopish", onclick: closeSheet }, "×")),
    ...children.filter(Boolean)
  );
  sheet.showModal();
  sheet.scrollTop = 0;
  tg?.BackButton?.show();
}
sheet.addEventListener("close", () => tg?.BackButton?.hide());
sheet.addEventListener("click", (event) => event.target === sheet && closeSheet());
tg?.BackButton?.onClick(closeSheet);
