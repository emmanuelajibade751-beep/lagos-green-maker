// Tropical_Dawn_Calmer_birds.wav by profdrums, CC0. https://freesound.org/s/148878/
const forestAudio = document.getElementById('forestAudio');
const forestToggle = document.getElementById('forestToggle');
const forestError = document.getElementById('forestError');

function showPlaybackState() {
  const playing = !forestAudio.paused && !forestAudio.error;
  forestToggle.setAttribute('aria-pressed', String(playing));
  forestToggle.title = playing ? 'Pause forest sounds' : 'Play forest sounds';
}

for (const event of ['play', 'pause', 'ended', 'error']) {
  forestAudio.addEventListener(event, showPlaybackState);
}

forestToggle.addEventListener('click', async () => {
  forestError.hidden = true;
  if (!forestAudio.paused && !forestAudio.error) {
    forestAudio.pause();
    return;
  }
  try {
    if (forestAudio.error) forestAudio.load();
    await forestAudio.play();
  } catch (error) {
    if (error.name === 'AbortError') return;
    forestError.textContent = 'Forest sound could not play. Tap the sound button to try again.';
    forestError.hidden = false;
    showPlaybackState();
  }
});
