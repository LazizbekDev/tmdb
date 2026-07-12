export default async function episodes(ctx, file) {
    if (!ctx.session.seriesData) {
        ctx.session.seriesData = {};
    }
    
    if (ctx.session.seriesData.currentSeasonIndex === undefined) {
        ctx.session.seriesData.currentSeasonIndex = 0;
        ctx.session.seriesData.currentEpisodeNumber = 1;
        ctx.session.seriesData.seasons = [{
            seasonNumber: "1",
            episodes: []
        }];
    }

    const { currentSeasonIndex, currentEpisodeNumber } = ctx.session.seriesData;
    const currentSeason = ctx.session.seriesData.seasons[currentSeasonIndex];

    // Add the episode to the current season
    currentSeason.episodes.push({
        episodeNumber: String(currentEpisodeNumber),
        fileId: file.file_id,
    });

    // Increment episode number for the next upload
    ctx.session.seriesData.currentEpisodeNumber += 1;

    await ctx.reply(`Season ${currentSeason.seasonNumber}, Episode ${currentEpisodeNumber} added! Send the next episode, move to the Next Season, or press Done.`, {
        reply_markup: {
            inline_keyboard: [
                [{ text: "➕ Next Season", callback_data: "next_season_add" }],
                [{ text: "✅ Done", callback_data: "done_series" }]
            ]
        }
    });
}