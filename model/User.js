import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    telegramId: {
        type: String,
        required: true,
        unique: true,
    },
    firstName: {
        type: String,
        required: false,
    },
    username: {
        type: String,
        required: false,
    },
    accessCount: {
        type: Number,
        default: 0, // Tracks how many movies they have accessed
    },
    lastAccessed: {
        type: Date,
        default: Date.now, // Optionally track when they last accessed a movie
    },
    suggestedMovies: {
        type: [String],
        default: [], // IDs of movies suggested to this user
    },
    accessedMovies: {
        type: [String],
        default: [], // IDs of movies the user has accessed
    },
    isSubscribed: {
        type: Boolean,
        default: false, // Track whether they've joined the channel or not
    },
    leftTheBot: {
        type: Boolean,
        default: false,
    },
    inActive: { type: Boolean, default: false },
    isBlocked: {
        type: Boolean,
        default: false, // Admin-blocked from using the bot
    },
    savedMovies: {
        type: [String],
        default: [], // IDs of movies the user has saved
    },
    favoriteGenres: {
        type: [String],
        default: [],
    },
    notificationsEnabled: {
        type: Boolean,
        default: true,
    },
    onboardingCompleted: {
        type: Boolean,
        default: false,
    },
    rejectedMovies: {
        type: [String],
        default: [],
    },
    likedMovies: { type: [String], default: undefined }, // "Liked" bosilgan kontent ID'lari, eski userlarda yo'q
    // Faqat true bo'lsa captchadan o'tgan. false yoki yo'q (eski userlar) — bot deb hisoblanadi
    captchaVerified: { type: Boolean },
    // Quyidagilarda default yo'q: eski hujjatlarni save() qilganda ustidan yozilmasin
    referredBy: { type: String }, // taklif qilgan userning telegramId'si
    referralConfirmed: { type: Boolean }, // kanalga qo'shilgach true, chiqsa false
    referralConfirmedAt: { type: Date }, // birinchi tasdiqlangan vaqt
    dailyDate: { type: String },
    dailyContent: { type: [String], default: undefined }, // bugun berilgan kontentlar
});

userSchema.index({ lastAccessed: -1 }); // admin user ro'yxati uchun

userSchema.index({ referredBy: 1, referralConfirmed: 1 });

const User = mongoose.model("User", userSchema);

export default User;
