import mongoose from "mongoose";
import { cleanText } from "#utilities/utilities.js";

const movieSchema = new mongoose.Schema({
  name: { type: String, required: true },
  cleanedName: { type: String, required: true, index: true }, // Qo‘shilgan maydon
  keywords: [{ type: String }],
  cleanedKeywords: [{ type: String, index: true }], // Qo‘shilgan maydon
  caption: { type: String },
  teaser: { type: String },
  fileType: { type: String },
  size: { type: String },
  duration: { type: String },
  views: { type: Number, default: 0 },
  movieUrl: { type: String },
  accessedBy: { type: [String], default: []},
  prevMovie: { type: mongoose.Schema.Types.ObjectId, ref: "Movie", default: null },
  nextMovie: { type: mongoose.Schema.Types.ObjectId, ref: "Movie", default: null },
  channelPublishAt: { type: Date, default: null },
  channelPostedAt: { type: Date, default: null },
  aiReaction: {
    intro: { type: String },
    body: { type: String },
    emoji: { type: String },
    tone: { type: String },
    moodTags: [{ type: String }],
    generatedAt: { type: Date },
  },
});

movieSchema.index({ name: "text", keywords: "text" }); // Text search uchun
movieSchema.index({ channelPostedAt: 1, channelPublishAt: 1 });
// Pre-save hook bilan tozalash
movieSchema.pre("save", function (next) {
  this.cleanedName = cleanText(this.name);
  this.cleanedKeywords = this.keywords.map(cleanText);
  next();
});

const Movie = mongoose.model("Movie", movieSchema);
export default Movie;
