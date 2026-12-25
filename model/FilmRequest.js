import mongoose from "mongoose";

const userSubmissionSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  name: { type: String, required: true },
  request: { type: String, required: true },
  timestamp: { type: Date, required: true, index: true },
  // Eski hujjatlarda yo'q: maydon bo'lmasa so'rov ochiq hisoblanadi
  status: { type: String, enum: ["added", "rejected"] },
  handledAt: { type: Date },
});

export default mongoose.model("UserSubmission", userSubmissionSchema);
