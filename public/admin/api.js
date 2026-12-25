import { tg } from "./dom.js";

export async function api(path, body) {
  const response = await fetch(`api${path}`, {
    method: body ? "POST" : "GET",
    headers: { "telegram-init-data": tg?.initData || "", ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Server javob bermadi. Qayta urinib ko'ring.");
  }
  return data;
}
