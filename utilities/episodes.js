const byNumber = (field) => (a, b) => parseInt(a[field]) - parseInt(b[field]);

export const sortSeasons = (seasons = []) => [...seasons].sort(byNumber("seasonNumber"));
export const sortEpisodes = (episodes = []) => [...episodes].sort(byNumber("episodeNumber"));

// Oxirgi fasl bo'sh qolgan bo'lsa (epizodlari o'chirilgan) o'sha to'ldiriladi, raqam tashlab ketilmaydi
export function nextSeasonNumber(seasons) {
  const last = sortSeasons(seasons).at(-1);
  if (!last) {
    return "1";
  }
  return last.episodes?.length ? String(parseInt(last.seasonNumber) + 1) : last.seasonNumber;
}

export function nextEpisodeNumber(season) {
  const last = sortEpisodes(season?.episodes).at(-1);
  return last ? String(parseInt(last.episodeNumber) + 1) : "1";
}
