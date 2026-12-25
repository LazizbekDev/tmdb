const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();
tg.setHeaderColor('#07070f');
tg.setBackgroundColor('#07070f');

const $ = (id) => document.getElementById(id);

// URLSearchParams qiymatni o'zi dekod qiladi. Ikkinchi marta dekod qilinsa, nomdagi "%" xato beradi.
const parseParams = () => {
  const params = new URLSearchParams(window.location.search);
  return {
    videoUrl: params.get('video'),
    movieName: params.get('name') || 'Movie',
    botUser: params.get('bot_username') || ''
  };
};

const showError = (title = 'Unavailable', msg = 'Teaser link is invalid or missing.') => {
  $('loaderState').classList.add('hidden');
  $('playerWrap').classList.add('hidden');
  $('errorState').style.display = 'block';
  $('errorTitle').textContent = title;
  $('errorMsg').textContent = msg;
};

const init = () => {
  const { videoUrl, movieName, botUser } = parseParams();

  // Update title
  $('movieTitle').textContent = movieName;
  $('movieSubtitle').textContent = 'Watch the official teaser';

  if (!videoUrl) {
    showError('No Teaser Found', 'This content does not have a teaser yet.');
    return;
  }

  const video = $('teaser');
  video.src = videoUrl;

  // When video can play — show player
  video.addEventListener('canplay', () => {
    $('loaderState').classList.add('hidden');
    $('playerWrap').classList.remove('hidden');
    $('actions').classList.remove('hidden');
  }, { once: true });

  // On error
  video.addEventListener('error', () => {
    showError('Playback Error', 'Could not load the teaser. Try again later.');
  });

  // ── Share to Story button (optional) ──
  $('shareBtn').addEventListener('click', () => {
    if (tg.shareToStory) {
      try {
        tg.shareToStory(videoUrl, {
          text: `🎬 ${movieName} — watch it on @${botUser}!`
        });
      } catch (err) {
        console.error('Story share error:', err);
      }
    } else {
      // Fallback: copy link or just close
      showError('Update Required', 'Your Telegram app does not support Stories. Please update and try again.');
    }
  });

  // ── Close button ──
  $('closeBtn').addEventListener('click', () => {
    tg.close();
  });
};

init();
