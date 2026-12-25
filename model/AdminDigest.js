import mongoose from "mongoose";

// Bitta hujjat: adminga kunlik xulosa oxirgi marta qachon tayyorlangani
const adminDigestSchema = new mongoose.Schema({
  sentAt: { type: Date, required: true },
});

export default mongoose.model("AdminDigest", adminDigestSchema);
