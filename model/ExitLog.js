import mongoose from "mongoose";

// Botni bloklagan user bazadan o'chiriladi. Bu yerda faqat sanalar qoladi, kimligi saqlanmaydi.
const exitLogSchema = new mongoose.Schema({
  joinedAt: { type: Date, required: true },
  leftAt: { type: Date, default: Date.now, index: true },
});

export default mongoose.model("ExitLog", exitLogSchema);
