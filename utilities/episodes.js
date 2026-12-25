const byNumber = (field) => (a, b) => parseInt(a[field]) - parseInt(b[field]);

export const sortSeasons = (seasons = []) => [...seasons].sort(byNumber("seasonNumber"));
export const sortEpisodes = (episodes = []) => [...episodes].sort(byNumber("episodeNumber"));

export function nextEpisodeNumber(season) {
  const last = sortEpisodes(season?.episodes).at(-1);
  return last ? String(parseInt(last.episodeNumber) + 1) : "1";
}
