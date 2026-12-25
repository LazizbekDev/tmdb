// Serverning tashqi manzili. Render'da URL berilmagan bo'lsa ham ishlaydi.
export function publicUrl(path) {
  const base = process.env.URL || process.env.RENDER_EXTERNAL_URL;
  return base ? `${base.replace(/\/+$/, "")}${path}` : "";
}

export const adminPanelUrl = () => publicUrl("/admin/");

// Telegram web_app tugmasi faqat https manzilni qabul qiladi
export const adminPanelRow = (text = "📊 Boshqaruv paneli") => {
  const url = adminPanelUrl();
  return url.startsWith("https://") ? [[{ text, web_app: { url } }]] : [];
};
