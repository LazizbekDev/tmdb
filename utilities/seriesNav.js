export function generateSeriesKeyboard(series, currentSeasonNum, currentEpisodeNum) {
    const keyboard = [];
    
    // Season navigation
    const sortedSeasons = [...(series.series || [])].sort((a, b) => parseInt(a.seasonNumber) - parseInt(b.seasonNumber));
    if (sortedSeasons.length > 1) {
        const seasonsPerRow = 4;
        for (let i = 0; i < sortedSeasons.length; i += seasonsPerRow) {
            const seasonRow = [];
            for (let j = i; j < i + seasonsPerRow && j < sortedSeasons.length; j++) {
                const sNum = sortedSeasons[j].seasonNumber;
                seasonRow.push({
                    text: sNum === String(currentSeasonNum) ? `▪️ S${sNum} ▪️` : `S${sNum}`,
                    callback_data: `ser_${series._id}_${sNum}_1` // Load episode 1 of that season
                });
            }
            keyboard.push(seasonRow);
        }
    }

    const currentSeason = sortedSeasons.find(s => s.seasonNumber === String(currentSeasonNum));
    const totalEpisodes = currentSeason && currentSeason.episodes ? currentSeason.episodes.length : 0;
    
    const episodesPerRow = 5;
    const currentEp = parseInt(currentEpisodeNum);

    // Group buttons into rows of 5
    for (let i = 0; i < totalEpisodes; i += episodesPerRow) {
        const row = [];
        for (let j = i; j < i + episodesPerRow && j < totalEpisodes; j++) {
            const epNum = j + 1;
            row.push({
                text: epNum === currentEp ? `· ${epNum} ·` : `${epNum}`,
                callback_data: `ser_${series._id}_${currentSeasonNum}_${epNum}`,
            });
        }
        keyboard.push(row);
    }

    return keyboard;
}
