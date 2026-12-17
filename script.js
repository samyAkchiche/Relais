const slides = [...document.querySelectorAll('.slide')];
const progressItems = [...document.querySelectorAll('.progress-item')];
const experience = document.querySelector('#experience');
const currentNumber = document.querySelector('#currentNumber');
const phoneController = document.querySelector('#phoneController');
const phoneChapter = document.querySelector('#phoneChapter');
const phoneTitle = document.querySelector('#phoneTitle');
const phoneText = document.querySelector('#phoneText');
const phoneNumber = document.querySelector('#phoneNumber');
const themes = ['#ff4a24', '#f4cf3d', '#3154d6', '#ec9bb7', '#e8e2d0'];

const chapters = slides.map((slide) => {
  const title = slide.querySelector('h1')?.innerHTML || '';
  const text = slide.querySelector('.lede')?.innerText || '';
  return { title, text };
});

let currentIndex = 0;
let channel = null;

if ('BroadcastChannel' in window) {
  channel = new BroadcastChannel('paris8-relais');
}

function setSlide(index, broadcast = true) {
  currentIndex = Math.max(0, Math.min(index, slides.length - 1));

  slides.forEach((slide, slideIndex) => {
    slide.classList.toggle('is-active', slideIndex === currentIndex);
  });
  progressItems.forEach((item, itemIndex) => {
    item.classList.toggle('is-active', itemIndex === currentIndex);
  });

  const number = String(currentIndex + 1).padStart(2, '0');
  currentNumber.textContent = number;
  experience.style.background = themes[currentIndex];

  phoneChapter.textContent = `CHAPITRE ${number}`;
  phoneNumber.textContent = number;
  phoneTitle.innerHTML = chapters[currentIndex].title;
  phoneText.textContent = chapters[currentIndex].text;

  if (broadcast) {
    const message = { type: 'slide', index: currentIndex };
    channel?.postMessage(message);
    localStorage.setItem('paris8-relais-slide', String(currentIndex));
    fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ index: currentIndex }),
      keepalive: true
    }).catch(() => {});
  }
}

const params = new URLSearchParams(window.location.search);
const isPhone = params.get('mode') === 'phone';

if (isPhone) {
  document.body.classList.add('phone-mode');
  const savedIndex = Number(localStorage.getItem('paris8-relais-slide') || 0);
  setSlide(savedIndex, false);
} else {
  setSlide(0, false);
  const qr = document.querySelector('#qrCode');
  const isLocalPreview = ['localhost', '127.0.0.1', '0.0.0.0'].includes(window.location.hostname);
  qr.src = isLocalPreview ? '/qr' : '/api/qr';
}

channel?.addEventListener('message', (event) => {
  if (event.data?.type === 'slide') setSlide(event.data.index, false);
});

window.addEventListener('storage', (event) => {
  if (event.key === 'paris8-relais-slide') {
    setSlide(Number(event.newValue || 0), false);
  }
});

setInterval(async () => {
  try {
    const response = await fetch('/api/state', { cache: 'no-store' });
    if (!response.ok) return;
    const state = await response.json();
    if (Number.isInteger(state.index) && state.index !== currentIndex) {
      setSlide(state.index, false);
    }
  } catch {
    // The local server remains the source of truth when it is available.
  }
}, 400);

progressItems.forEach((item) => {
  item.addEventListener('click', () => setSlide(Number(item.dataset.go)));
});

document.querySelector('#prevButton')?.addEventListener('click', () => {
  setSlide(currentIndex === 0 ? slides.length - 1 : currentIndex - 1);
});

document.querySelector('#nextButton')?.addEventListener('click', () => {
  setSlide(currentIndex === slides.length - 1 ? 0 : currentIndex + 1);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') setSlide(currentIndex === 0 ? slides.length - 1 : currentIndex - 1);
  if (event.key === 'ArrowRight') setSlide(currentIndex === slides.length - 1 ? 0 : currentIndex + 1);
  if (event.key === 'Home') setSlide(0);
  if (event.key === 'End') setSlide(slides.length - 1);
});

let touchStartX = 0;
document.addEventListener('touchstart', (event) => {
  touchStartX = event.changedTouches[0].clientX;
}, { passive: true });
document.addEventListener('touchend', (event) => {
  if (!isPhone) return;
  const distance = event.changedTouches[0].clientX - touchStartX;
  if (Math.abs(distance) > 50) {
    setSlide(distance > 0
      ? (currentIndex === 0 ? slides.length - 1 : currentIndex - 1)
      : (currentIndex === slides.length - 1 ? 0 : currentIndex + 1));
  }
}, { passive: true });

const soundButton = document.querySelector('#soundButton');
const soundLabel = document.querySelector('#soundLabel');
let audioContext = null;
let ambientNodes = [];
let ambientGain = null;

soundButton?.addEventListener('click', async () => {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const gain = audioContext.createGain();
    gain.gain.value = 0;
    gain.connect(audioContext.destination);
    ambientGain = gain;

    [110, 165, 220].forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const voiceGain = audioContext.createGain();
      oscillator.type = index === 1 ? 'triangle' : 'sine';
      oscillator.frequency.value = frequency;
      voiceGain.gain.value = index === 2 ? 0.45 : 0.25;
      oscillator.connect(voiceGain).connect(gain);
      oscillator.start();
      ambientNodes.push(oscillator);
    });
  }

  if (audioContext.state === 'suspended') await audioContext.resume();
  const isOn = soundButton.classList.toggle('is-on');
  soundLabel.textContent = isOn ? 'SON ON' : 'SON';
  if (ambientGain) ambientGain.gain.setTargetAtTime(isOn ? 0.06 : 0, audioContext.currentTime, 0.08);
});
