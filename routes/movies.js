import Movie from "#model/MovieModel.js";
import { checkAdmin, isAdminRequest } from "#middleware/auth.js";
import { getTeaserPath, isTeaser, teaserUrl } from "#utilities/teaserFile.js";
import axios from "axios";
import mongoose from "mongoose";
import User from "#model/User.js";
import { linkMovies, unlinkMovie } from "#utilities/movieLinks.js";
import { escapeRegex } from "#utilities/text.js";
import { cleanText } from "#utilities/utilities.js";
import { formatCpuUsage, formatMemoryUsage, formatUptime, getSystemLoad } from "#utilities/vote.js";
import { pipeline } from "node:stream/promises";

// Sayt hammaga ochiq: userlar ID'si va kino fayli faqat adminga beriladi.
// Sayt movieUrl'ning bor-yo'qligini tekshiradi, shuning uchun boolean qoladi.
const toPublic = (movie) => {
  const result = { ...movie, movieUrl: Boolean(movie.movieUrl) };
  delete result.accessedBy;
  return result;
};
const forRequest = (req, movie) => (isAdminRequest(req) ? movie : toPublic(movie));


// Kutilmagan xato log'ga yoziladi. Tashqariga faqat umumiy matn chiqadi, ichki tafsilot emas.
const route = (errorMessage, handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    console.error(`${errorMessage} (${req.method} ${req.path}):`, error);
    res.status(500).json({ error: errorMessage });
  }
};

async function health(req, res) {
  res.json({
    status: "success",
    message: "Bot is running!",
    timestamp: new Date().toISOString(),
    uptime: formatUptime(process.uptime()),
    memoryUsage: formatMemoryUsage(process.memoryUsage().heapUsed),
    cpuUsage: formatCpuUsage(process.cpuUsage()),
    systemLoad: getSystemLoad(),
    usersCount: await User.countDocuments(),
  });
}

async function listMovies(req, res) {
  const movies = await Movie.find().lean();
  res.json(isAdminRequest(req) ? movies : movies.map(toPublic));
}

async function getMovie(req, res) {
  const movie = await Movie.findById(req.params.id).lean();
  if (!movie) {
    return res.status(404).json({ error: "Film topilmadi" });
  }
  res.json(forRequest(req, movie));
}

async function recommend(req, res) {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: "Invalid movie ID format" });
  }
  const movie = await Movie.findById(id).select("keywords").lean();
  if (!movie) {
    return res.status(404).json({ error: "Movie not found" });
  }

  const keywords = (movie.keywords || [])
    .flatMap((keyword) => keyword.replace(/#/g, "").split(/[\s,]+/))
    .filter(Boolean)
    .map((keyword) => keyword.toLowerCase());

  const recommendations = await Movie.aggregate([
    {
      $match: {
        _id: { $ne: new mongoose.Types.ObjectId(id) },
        $or: [{ keywords: { $in: keywords } }, { keywords: { $regex: keywords.map(escapeRegex).join("|"), $options: "i" } }],
      },
    },
    { $sample: { size: 5 } },
  ]);
  res.json(recommendations.map((item) => forRequest(req, item)));
}

async function linkNeighbor(movie, { prevMovie, nextMovie }) {
  if (prevMovie) {
    await linkMovies(prevMovie, movie._id);
  } else if (nextMovie) {
    await linkMovies(movie._id, nextMovie);
  }
}

const NAME_ERROR = "Nomda kamida bitta lotin harfi yoki raqam bo‘lishi kerak";

// Qidiruv shu qiymat bo'yicha ishlaydi. Nom yaroqsiz bo'lsa bo'sh satr qaytadi.
const toCleanedName = (name) => (typeof name === "string" ? cleanText(name) : "");

async function createMovie(req, res) {
  const { body } = req;
  const cleanedName = toCleanedName(body.name);
  if (!cleanedName) {
    return res.status(400).json({ error: NAME_ERROR });
  }

  const movie = new Movie({
    name: body.name,
    cleanedName,
    caption: body.caption,
    movieUrl: body.movieUrl,
    keywords: body.keywords,
    fileType: body.fileType,
    teaser: body.teaser,
    size: body.size,
    duration: body.duration,
    views: body.views || 0,
    accessedBy: body.accessedBy || [],
    prevMovie: body.prevMovie || null,
    nextMovie: body.nextMovie || null,
    channelPublishAt: body.channelPublishAt || null,
  });
  await movie.save();
  await linkNeighbor(movie, body);
  res.json(movie);
}

const toList = (value) => (Array.isArray(value) ? value : []);
const toText = (value) => value || "";

const OPTIONAL_FIELDS = {
  keywords: toList,
  teaser: toText,
  size: toText,
  duration: toText,
  views: (value) => parseInt(value, 10) || 0,
  accessedBy: toList,
  channelPublishAt: (value) => value || null,
};

// Yuborilmagan maydon bazadagi holicha qoladi: aks holda ko'rishlar va kirish tarixi o'chib ketadi
const pickOptionalFields = (body) =>
  Object.fromEntries(
    Object.entries(OPTIONAL_FIELDS)
      .filter(([field]) => body[field] !== undefined)
      .map(([field, normalize]) => [field, normalize(body[field])])
  );

async function updateMovie(req, res) {
  const { body } = req;
  if (!body.name || !body.caption || !body.movieUrl || !body.fileType) {
    return res.status(400).json({ error: "Name, caption, movieUrl, and fileType are required" });
  }
  const cleanedName = toCleanedName(body.name);
  if (!cleanedName) {
    return res.status(400).json({ error: NAME_ERROR });
  }

  const movie = await Movie.findById(req.params.id);
  if (!movie) {
    return res.status(404).json({ error: "Film topilmadi" });
  }
  movie.set({
    name: body.name,
    cleanedName,
    caption: body.caption,
    movieUrl: body.movieUrl,
    fileType: body.fileType,
    ...pickOptionalFields(body),
  });
  // save() kerak: cleanedKeywords hook'da hisoblanadi
  await movie.save();
  await linkNeighbor(movie, body);
  res.json(await Movie.findById(movie._id));
}

async function deleteMovie(req, res) {
  await unlinkMovie(req.params.id);
  const movie = await Movie.findByIdAndDelete(req.params.id);
  if (!movie) {
    return res.status(404).json({ error: "Film topilmadi" });
  }
  res.json({ browserslist: { status: "OK" } });
}

// Teaser havolasi (sayt va admin panel uchun)
async function getTeaserLink(req, res) {
  const { fileId } = req.params;
  if (!(await isTeaser(fileId))) {
    return res.status(404).json({ error: "Teaser topilmadi" });
  }
  await getTeaserPath(fileId);
  res.json({ fileUrl: teaserUrl(fileId) });
}

async function pipeTeaser(req, res, fileId) {
  const filePath = await getTeaserPath(fileId);
  const upstream = await axios.get(`https://api.telegram.org/file/bot${process.env.BOT_TOKEN}/${filePath}`, {
    responseType: "stream",
    decompress: false,
    timeout: 15000,
    // iOS videoni faqat Range bilan ochadi
    headers: { "Accept-Encoding": "identity", ...(req.headers.range && { Range: req.headers.range }) },
  });

  res.status(upstream.status);
  for (const name of ["content-length", "content-range", "accept-ranges"]) {
    if (upstream.headers[name]) {
      res.setHeader(name, upstream.headers[name]);
    }
  }
  res.setHeader("Content-Type", "video/mp4");
  res.setHeader("Cache-Control", "public, max-age=86400");
  await pipeline(upstream.data, res);
}

// Teaser videosini Telegram'dan uzatadi: token serverdan chiqmaydi
async function streamTeaser(req, res) {
  const { fileId } = req.params;
  if (!(await isTeaser(fileId))) {
    return res.status(404).json({ error: "Teaser topilmadi" });
  }
  try {
    await pipeTeaser(req, res, fileId);
  } catch (error) {
    // Tomoshabin videoni yopib qo'ysa ham shu yerga tushadi.
    // Faqat message: axios xatosining o'zida tokenli havola bor.
    if (error.code !== "ERR_STREAM_PREMATURE_CLOSE") {
      console.error("Teaser uzatishda xato:", error.message);
    }
    if (!res.headersSent) {
      res.status(502).json({ error: "Teaserni olishda xatolik" });
    }
  }
}

export default function setupRoutes(app) {
  app.get("/", route("Something went wrong", health));

  app.get("/api/movies", route("Filmlarni olishda xatolik", listMovies));
  app.get("/api/movies/:id", route("Filmni olishda xatolik", getMovie));
  app.get("/api/recommendations/:id", route("Failed to fetch recommendations", recommend));
  app.get("/api/file/:fileId", route("Faylni olishda xatolik", getTeaserLink));
  app.get("/api/teaser/:fileId", route("Teaserni olishda xatolik", streamTeaser));

  app.post("/api/movies", checkAdmin, route("Film qo‘shishda xatolik", createMovie));
  app.put("/api/movies/:id", checkAdmin, route("Filmni yangilashda xatolik", updateMovie));
  app.delete("/api/movies/:id", checkAdmin, route("Filmni o‘chirishda xatolik", deleteMovie));
}
