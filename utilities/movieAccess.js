import AccessLog from "#model/AccessLog.js";
import { notifyAdminContentAccessed } from "#utilities/admin_notifier.js";
import { sendSoftJoin } from "#utilities/messages/membershipMessage.js";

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
  const writes = [
    content.save(),
    AccessLog.create({ contentType, userId: userIdStr, contentId: content._id }),
  ];

  if (contentType === "Movie") {
    user.accessedMovies = user.accessedMovies || [];
    user.accessedMovies.push(content._id);
    writes.push(user.save());
  }

  await Promise.all(writes);
  // Admin xabari foydalanuvchini kuttirmasin (xatoni o'zi ushlaydi)
  notifyAdminContentAccessed(ctx, from, content, contentType);
  return true;
}

// A'zo bo'lmagan user birinchi marta ochganda hisoblanadi, birinchisida kanalga taklif qilinadi
export async function countGuestAccess(ctx, user) {
  user.accessCount++;
  await user.save();
  if (user.accessCount === 1) {
    await sendSoftJoin(ctx);
  }
}
