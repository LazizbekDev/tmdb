/**
 * Rule-based recommendations to grow bot activity from live stats.
 * Returns prioritized actionable tips in Uzbek (max ~6).
 */
export function buildRecommendations(stats) {
  const tips = [];
  const { totals, growth, engagement, audience, support, top } = stats;

  const push = (priority, text) => tips.push({ priority, text });

  // Engagement health
  if (totals.users >= 20 && engagement.weeklyActiveRate < 8) {
    push(
      1,
      `Haftalik faollik past (${engagement.weeklyActiveRate}%). /suggest yuboring yoki yangi kontent haqida kanalda post qiling.`
    );
  } else if (engagement.dailyActiveRate < 2 && totals.users >= 30) {
    push(
      2,
      `Kunlik faol foydalanuvchilar kam (${engagement.activeUsers.d1}). Trending yoki watchlist reminderlarni kuchaytiring.`
    );
  }

  // Catalog freshness
  if (growth.movies.d7 + growth.series.d7 === 0) {
    push(
      1,
      "Oxirgi 7 kunda yangi film/serial qo'shilmagan. Yangi kontent — eng kuchli o'sish signalidir."
    );
  } else if (growth.movies.d7 + growth.series.d7 < 3 && totals.catalog > 20) {
    push(
      3,
      `Haftada faqat ${growth.movies.d7 + growth.series.d7} ta yangi kontent. Haftasiga kamida 3–5 ta qo'shish tavsiya etiladi.`
    );
  }

  // User growth
  if (growth.users.d7 === 0 && totals.users > 0) {
    push(
      2,
      "Yangi foydalanuvchi kelmagan. Deep-link / sharing va kanal postlarini ko'paytiring."
    );
  }

  // Churn
  if (audience.leftRate >= 12) {
    push(
      1,
      `Botni tark etganlar ${audience.leftRate}% (${audience.leftTheBot}). Spamni kamaytiring, sifatli tavsiyalar bering.`
    );
  }
  if (audience.inactiveRate >= 15) {
    push(
      2,
      `Nofaol belgisi bor: ${audience.inactive} ta (${audience.inactiveRate}%). Qayta jalb qilish xabarini ehtiyot bilan sinab ko'ring.`
    );
  }

  // Conversion / funnel
  if (audience.subscribedRate < 40 && totals.users >= 15) {
    push(
      2,
      `Kanal obunasi ${audience.subscribedRate}%. Join reminder va eksklyuziv kontent bilan konversiyani oshiring.`
    );
  }
  if (audience.onboardingRate < 35 && totals.users >= 20) {
    push(
      3,
      `Onboarding tugatganlar ${audience.onboardingRate}%. Janr tanlashni soddalashtiring yoki majburiy qadamlarni qisqartiring.`
    );
  }
  if (audience.watchlistRate < 10 && totals.users >= 25) {
    push(
      3,
      `Watchlist foizi past (${audience.watchlistRate}%). "Keyinroq ko'rish" tugmasini captionlarda ko'proq ko'rsating.`
    );
  }

  // Content mix
  const movie7 = engagement.movieUnlocks.d7;
  const series7 = engagement.seriesUnlocks.d7;
  const unlockTotal7 = movie7 + series7;
  if (unlockTotal7 >= 10) {
    if (movie7 / unlockTotal7 >= 0.85 && totals.series > 0) {
      push(
        4,
        "Foydalanuvchilar asosan film ochmoqda. Seriallar uchun alohida promo yoki trending serial postlari qiling."
      );
    } else if (series7 / unlockTotal7 >= 0.85 && totals.movies > 0) {
      push(
        4,
        "Seriallar ustun. Yangi filmlarni highlight qilib katalog balansini saqlang."
      );
    }
  }

  // Support backlog
  if (support.openFeedback >= 3) {
    push(
      1,
      `${support.openFeedback} ta javobsiz feedback bor. Tez javob — retentionni oshiradi (/messages).`
    );
  }
  if (support.requests.d7 >= 5) {
    push(
      2,
      `Haftada ${support.requests.d7} ta film so'rovi. Eng ko'p so'ralganlarni birinchi bo'lib qo'shing.`
    );
  } else if (support.requests.d7 === 0 && engagement.unlocks.d7 > 0) {
    push(
      5,
      "Film so'rovlari yo'q — foydalanuvchilarga so'rov yuborishni eslatib, talabni o'lchashingiz mumkin."
    );
  }

  // Notifications leverage
  if (
    audience.notificationsOn >= 10 &&
    engagement.weeklyActiveRate < 12 &&
    audience.notificationsRate >= 50
  ) {
    push(
      3,
      `${audience.notificationsOn} ta bildirishnoma yoqilgan. Suggest cron orqali shaxsiy tavsiya yuborish faollikni ko'taradi.`
    );
  }

  // Positive reinforcement when healthy
  if (tips.length === 0) {
    if (top.trending7.length > 0) {
      push(
        5,
        `Yaxshi holat. Trending: «${top.trending7[0].name}» — shu kontent atrofida kanal postini kuchaytiring.`
      );
    } else {
      push(
        5,
        "Asosiy metrikalar barqaror. Yangi kontent va sharing orqali o'sishni davom ettiring."
      );
    }
  }

  tips.sort((a, b) => a.priority - b.priority);
  return tips.slice(0, 6).map((t) => t.text);
}
