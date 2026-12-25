export const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

// Model o'chirilsa kodga tegmasdan .env dagi GROQ_MODEL orqali almashtiriladi.
// Funksiya: .env import'lardan keyin yuklanadi, shuning uchun so'rov paytida o'qiladi.
export const groqModelParams = () => ({
  model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
  // gpt-oss "reasoning" modeli: tezroq javob uchun eng past daraja
  ...(!process.env.GROQ_MODEL && { reasoning_effort: "low", include_reasoning: false }),
});

// Groq javob bermay qolsa so'rov cheksiz osilib turmasin
const GROQ_TIMEOUT_MS = 15 * 1000;
export const groqTimeout = (ms = GROQ_TIMEOUT_MS) => AbortSignal.timeout(ms);
