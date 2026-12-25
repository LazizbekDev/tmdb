import Movie from "#model/MovieModel.js";
import { checkAdmin, isAdminRequest } from "#middleware/auth.js";
import { getTeaserPath, isTeaser, teaserUrl } from "#utilities/teaserFile.js";
import axios from "axios";
import mongoose from "mongoose";
import { pipeline } from "node:stream/promises";

// Sayt hammaga ochiq: userlar ID'si va kino fayli faqat adminga beriladi.
// Sayt movieUrl'ning bor-yo'qligini tekshiradi, shuning uchun boolean qoladi.
const toPublic = (movie) => {
  const result = { ...movie, movieUrl: Boolean(movie.movieUrl) };
  delete result.accessedBy;
  return result;
};
const forRequest = (req, movie) => (isAdminRequest(req) ? movie : toPublic(movie));

export default function setupRoutes(app) {
  // Health check route
  app.get("/", async (req, res) => {
    try {
      const { formatCpuUsage, formatMemoryUsage, formatUptime, getSystemLoad } =
        await import("#utilities/vote.js");
      const userCount = await (
        await import("#model/User.js")
      ).default.countDocuments();
      res.json({
        status: "success",
        message: "Bot is running!",
        timestamp: new Date().toISOString(),
        uptime: formatUptime(process.uptime()),
        memoryUsage: formatMemoryUsage(process.memoryUsage().heapUsed),
        cpuUsage: formatCpuUsage(process.cpuUsage()),
        systemLoad: getSystemLoad(),
        usersCount: userCount,
      });
    } catch (err) {
      res.status(500).json({
        status: "error",
        message: "Something went wrong",
        error: err.message,
      });
    }
  });

  // Barcha filmlarni olish
  app.get("/api/movies", async (req, res) => {
    try {
      const movies = await Movie.find().lean();
      const isAdmin = isAdminRequest(req);
      res.json(isAdmin ? movies : movies.map(toPublic));
    } catch (err) {
      console.error("Filmlarni olishda xato:", err);
      res.status(500).json({ error: "Filmlarni olishda xatolik" });
    }
  });

  // Bitta filmni ID bo‘yicha olish
  app.get("/api/movies/:id", async (req, res) => {
    try {
      const movie = await Movie.findById(req.params.id).lean();
      if (!movie) {
        return res.status(404).json({ error: "Film topilmadi" });
      }
      res.json(forRequest(req, movie));
    } catch (err) {
      console.error("Filmni olishda xato:", err);
      res.status(500).json({ error: "Filmni olishda xatolik" });
    }
  });

app.get("/api/recommendations/:id", async (req, res) => {
  try {

    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid movie ID format" });
    }

    // Fetch the movie
    const movie = await Movie.findById(req.params.id).select("keywords").lean();
    if (!movie) {
      console.log("Movie not found for ID:", req.params.id);
      return res.status(404).json({ error: "Movie not found" });
    }

    // Log movie keywords for debugging
    const normalizedKeywords = (movie.keywords || [])
      .flatMap((kw) => kw.replace(/#/g, "").split(/[\s,]+/))
      .filter((kw) => kw.trim() !== "")
      .map((kw) => kw.toLowerCase());
    console.log("Normalized keywords:", normalizedKeywords);

    // Fetch recommendations with randomization
    const recommendations = await Movie.aggregate([
      {
        $match: {
          _id: { $ne: new mongoose.Types.ObjectId(req.params.id) },
          $or: [
            { keywords: { $in: normalizedKeywords } }, // Matches array-based keywords
            { keywords: { $regex: normalizedKeywords.join("|"), $options: "i" } }, // Matches string-based keywords
          ],
        },
      },
      { $sample: { size: 5 } }, // Randomize results, return up to 5
    ]);

    console.log("Recommendations found:", recommendations.length);
    res.json(recommendations.map((movie) => forRequest(req, movie)));
  } catch (err) {
    console.error("Error in /recommendations/:id:", {
      message: err.message,
      stack: err.stack,
      movieId: req.params.id,
    });
    res.status(500).json({ error: "Failed to fetch recommendations", details: err.message });
  }
});

  // Yangi film qo‘shish
  app.post("/api/movies", checkAdmin, async (req, res) => {
    try {
      const movie = new Movie({
        name: req.body.name,
        caption: req.body.caption,
        movieUrl: req.body.movieUrl,
        keywords: req.body.keywords,
        fileType: req.body.fileType,
        teaser: req.body.teaser,
        size: req.body.size,
        duration: req.body.duration,
        views: req.body.views || 0,
        accessedBy: req.body.accessedBy || [],
        prevMovie: req.body.prevMovie || null,
        nextMovie: req.body.nextMovie || null,
        channelPublishAt: req.body.channelPublishAt || null,
      });
      await movie.save();
      if (req.body.prevMovie) {
        const { linkMovies } = await import("#utilities/movieLinks.js");
        await linkMovies(req.body.prevMovie, movie._id);
      } else if (req.body.nextMovie) {
        const { linkMovies } = await import("#utilities/movieLinks.js");
        await linkMovies(movie._id, req.body.nextMovie);
      }
      res.json(movie);
    } catch (err) {
      console.error("Film qo‘shishda xato:", err);
      res.status(500).json({ error: "Film qo‘shishda xatolik" });
    }
  });

  // Filmni yangilash
  app.put("/api/movies/:id", checkAdmin, async (req, res) => {
    try {
      console.log("PUT /api/movies/:id payload:", req.body); // Log incoming payload
      const {
        name,
        caption,
        movieUrl,
        keywords,
        fileType,
        teaser,
        size,
        duration,
        views,
        accessedBy,
        prevMovie,
        nextMovie,
        channelPublishAt,
      } = req.body;

      // Validate required fields
      if (!name || !caption || !movieUrl || !fileType) {
        return res.status(400).json({
          error: "Name, caption, movieUrl, and fileType are required",
        });
      }

      const updateData = {
        name,
        caption,
        movieUrl,
        keywords: Array.isArray(keywords) ? keywords : [],
        fileType,
        teaser: teaser || "",
        size: size || "",
        duration: duration || "",
        views: parseInt(views) || 0,
        accessedBy: Array.isArray(accessedBy) ? accessedBy : [],
      };

      if (channelPublishAt !== undefined) {
        updateData.channelPublishAt = channelPublishAt || null;
      }

      const movie = await Movie.findByIdAndUpdate(req.params.id, updateData, {
        new: true,
      });
      if (!movie) {
        return res.status(404).json({ error: "Film topilmadi" });
      }

      if (prevMovie) {
        const { linkMovies } = await import("#utilities/movieLinks.js");
        await linkMovies(prevMovie, movie._id);
      } else if (nextMovie) {
        const { linkMovies } = await import("#utilities/movieLinks.js");
        await linkMovies(movie._id, nextMovie);
      }

      res.json(await Movie.findById(movie._id));
    } catch (err) {
      console.error("Filmni yangilashda xato:", err);
      res
        .status(500)
        .json({ error: "Filmni yangilashda xatolik", details: err.message });
    }
  });

  // Filmni o‘chirish
  app.delete("/api/movies/:id", checkAdmin, async (req, res) => {
    try {
      const { unlinkMovie } = await import("#utilities/movieLinks.js");
      await unlinkMovie(req.params.id);
      const movie = await Movie.findByIdAndDelete(req.params.id);
      if (!movie) {
        return res.status(404).json({ error: "Film topilmadi" });
      }
      console.log(`Film o'chirildi: ${movie.name}`);
      res.json({ browserslist: { status: "OK" } });
    } catch (err) {
      console.error("Filmni o‘chirishda xato:", err);
      res.status(500).json({ error: "Filmni o‘chirishda xatolik" });
    }
  });

  // Teaser havolasi (sayt va admin panel uchun)
  app.get("/api/file/:fileId", async (req, res) => {
    try {
      const { fileId } = req.params;
      if (!(await isTeaser(fileId))) {
        return res.status(404).json({ error: "Teaser topilmadi" });
      }
      await getTeaserPath(fileId);
      res.json({ fileUrl: teaserUrl(fileId) });
    } catch (err) {
      console.error("Teaser havolasini olishda xato:", err.message);
      res.status(500).json({ error: "Faylni olishda xatolik" });
    }
  });

  // Teaser videosini Telegram'dan uzatadi: token serverdan chiqmaydi
  app.get("/api/teaser/:fileId", async (req, res) => {
    try {
      const { fileId } = req.params;
      if (!(await isTeaser(fileId))) {
        return res.status(404).json({ error: "Teaser topilmadi" });
      }

      const filePath = await getTeaserPath(fileId);
      const upstream = await axios.get(
        `https://api.telegram.org/file/bot${process.env.BOT_TOKEN}/${filePath}`,
        {
          responseType: "stream",
          decompress: false,
          timeout: 15000,
          // iOS videoni faqat Range bilan ochadi
          headers: { "Accept-Encoding": "identity", ...(req.headers.range && { Range: req.headers.range }) },
        }
      );

      res.status(upstream.status);
      for (const name of ["content-length", "content-range", "accept-ranges"]) {
        if (upstream.headers[name]) {
          res.setHeader(name, upstream.headers[name]);
        }
      }
      res.setHeader("Content-Type", "video/mp4");
      res.setHeader("Cache-Control", "public, max-age=86400");
      await pipeline(upstream.data, res);
    } catch (err) {
      // Tomoshabin videoni yopib qo'ysa ham shu yerga tushadi.
      // Faqat message: axios xatosining o'zida tokenli havola bor.
      if (err.code !== "ERR_STREAM_PREMATURE_CLOSE") {
        console.error("Teaser uzatishda xato:", err.message);
      }
      if (!res.headersSent) {
        res.status(502).json({ error: "Teaserni olishda xatolik" });
      }
    }
  });
}
