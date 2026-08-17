import AccessLog from "#model/AccessLog.js";
import { notifyAdminContentAccessed } from "#utilities/admin_notifier.js";

/**
 * Records first-time movie/series unlock. Returns whether this was a first access.
 */
export async function recordMovieAccess({ content, user, from, ctx, contentType = "Movie" }) {
  const userIdStr = from.id.toString();
  const hasAccessedBefore = content.accessedBy?.includes(userIdStr);

  if (hasAccessedBefore) {
    return false;
  }

  content.accessedBy = content.accessedBy || [];
  content.accessedBy.push(userIdStr);
  content.views = (content.views || 0) + 1;
  await content.save();

  if (contentType === "Movie") {
    user.accessedMovies = user.accessedMovies || [];
    user.accessedMovies.push(content._id);
    await user.save();
  }

  await AccessLog.create({ contentType, userId: userIdStr, contentId: content._id });
  await notifyAdminContentAccessed(ctx, from, content, contentType);
  return true;
}
