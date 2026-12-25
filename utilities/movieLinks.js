import Movie from "#model/MovieModel.js";
import { escapeRegex } from "#utilities/text.js";

export async function linkMovies(prevId, nextId) {
  if (String(prevId) === String(nextId)) {
    throw new Error("Cannot link a movie to itself");
  }

  const prev = await Movie.findById(prevId);
  const next = await Movie.findById(nextId);
  if (!prev || !next) {
    throw new Error("Movie not found");
  }

  if (prev.nextMovie && String(prev.nextMovie) !== String(nextId)) {
    await Movie.updateOne({ _id: prev.nextMovie }, { $set: { prevMovie: null } });
  }
  if (next.prevMovie && String(next.prevMovie) !== String(prevId)) {
    await Movie.updateOne({ _id: next.prevMovie }, { $set: { nextMovie: null } });
  }

  prev.nextMovie = next._id;
  next.prevMovie = prev._id;
  await prev.save();
  await next.save();
  return { prev, next };
}

export async function unlinkMovie(id) {
  const movie = await Movie.findById(id);
  if (!movie) {
    return null;
  }

  if (movie.prevMovie) {
    await Movie.updateOne(
      { _id: movie.prevMovie, nextMovie: movie._id },
      { $set: { nextMovie: null } }
    );
  }
  if (movie.nextMovie) {
    await Movie.updateOne(
      { _id: movie.nextMovie, prevMovie: movie._id },
      { $set: { prevMovie: null } }
    );
  }

  movie.prevMovie = null;
  movie.nextMovie = null;
  await movie.save();
  return movie;
}

export async function getLinkedNeighbors(movie) {
  if (!movie) {
    return { prev: null, next: null };
  }

  const prevId = movie.prevMovie?._id || movie.prevMovie || null;
  const nextId = movie.nextMovie?._id || movie.nextMovie || null;

  const [prev, next] = await Promise.all([
    prevId ? Movie.findById(prevId).select("name") : null,
    nextId ? Movie.findById(nextId).select("name") : null,
  ]);

  return { prev, next };
}

export async function searchMoviesForLink(query, excludeId, limit = 5) {
  const { cleanText } = await import("#utilities/utilities.js");
  const cleaned = cleanText(query);
  if (!cleaned) {
    return [];
  }

  return Movie.find({
    _id: { $ne: excludeId },
    $or: [
      { cleanedName: { $regex: cleaned, $options: "i" } },
      { name: { $regex: escapeRegex(query.trim()), $options: "i" } },
    ],
  })
    .select("name")
    .limit(limit)
    .lean();
}

export function linkPromptKeyboard(movieId) {
  return {
    inline_keyboard: [
      [{ text: "Oldingi qismga bog'lash", callback_data: `link_ask_${movieId}` }],
      [{ text: "O'tkazib yuborish", callback_data: "link_skip" }],
    ],
  };
}
