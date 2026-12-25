export const tg = window.Telegram?.WebApp;
export const $ = (id) => document.getElementById(id);

// Element yaratadi. Matn doim textContent orqali kiradi: nomlar va xabarlar HTML bo'lib ishlamaydi.
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith("on")) {
      node.addEventListener(name.slice(2), value);
    } else if (name === "class") {
      node.className = value;
    } else if (name in node && typeof value !== "string") {
      node[name] = value;
    } else {
      node.setAttribute(name, value);
    }
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export function s(tag, attrs = {}, text = "") {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.entries(attrs).forEach(([name, value]) => node.setAttribute(name, value));
  node.textContent = text;
  return node;
}

export const card = (title, note, ...children) =>
  h("section", { class: "card" }, h("h2", {}, title), note && h("p", { class: "note" }, note), ...children);
export const empty = (text) => h("p", { class: "empty" }, text);
