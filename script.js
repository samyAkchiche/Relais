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
let currentRevision = 0;
let syncAttempt = 0;
const params = new URLSearchParams(window.location.search);
const isPhone = params.get('mode') === 'phone';
let currentSessionId = params.get('session') || '';

function setConnectionStatus(connected) {
  const status = document.querySelector('.connected');
  if (!status) return;
  status.classList.toggle('is-disconnected', !connected);
  status.innerHTML = `<i></i> ${connected ? 'CONNECTÉ' : 'DÉCONNECTÉ'}`;
}

async function syncStateToServer(index, attempt = 0, revision = null) {
  const stateRevision = revision ?? (Date.now() * 10 + (++syncAttempt));
  try {
    const response = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ index, revision: stateRevision, sessionId: currentSessionId }),
      keepalive: true,
      cache: 'no-store'
    });
    if (response.status === 409) {
      const state = await response.json();
      if (Number.isInteger(state.revision)) currentRevision = state.revision;
      if (Number.isInteger(state.index)) setSlide(state.index, false);
      return;
    }
    if (!response.ok) throw new Error(`State sync failed: ${response.status}`);
    const state = await response.json();
    if (Number.isInteger(state.revision)) {
      currentRevision = state.revision;
    }
    setConnectionStatus(true);
  } catch (error) {
    setConnectionStatus(false);
    if (attempt < 2) {
      window.setTimeout(() => syncStateToServer(index, attempt + 1, stateRevision), 600);
    }
  }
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

  if (broadcast && isPhone) {
    void syncStateToServer(currentIndex);
  }
}

if (isPhone) {
  document.body.classList.add('phone-mode');
  setSlide(0, false);
  void validatePhoneSession();
} else {
  setSlide(0, false);
  void createScreenSession();
}

async function createScreenSession(existingSessionId = '') {
  try {
    const response = await fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(existingSessionId ? { sessionId: existingSessionId } : {})
    });
    if (!response.ok) throw new Error(`Session creation failed: ${response.status}`);
    const session = await response.json();
    currentSessionId = session.id;
    const qr = document.querySelector('#qrCode');
    const isLocalPreview = ['localhost', '127.0.0.1', '0.0.0.0'].includes(window.location.hostname);
    qr.src = `${isLocalPreview ? '/qr' : '/api/qr'}?session=${encodeURIComponent(session.id)}`;
  } catch {
    setConnectionStatus(false);
  }
}

async function validatePhoneSession() {
  if (!currentSessionId) {
    setConnectionStatus(false);
    phoneTitle.textContent = 'SESSION EXPIREE';
    phoneText.textContent = 'Scannez à nouveau le QR code affiché sur l’écran.';
    return;
  }
  try {
    const response = await fetch(`/api/session?session=${encodeURIComponent(currentSessionId)}`, { cache: 'no-store' });
    if (!response.ok) throw new Error('Invalid session');
    setConnectionStatus(true);
  } catch {
    setConnectionStatus(false);
    phoneTitle.textContent = 'SESSION EXPIREE';
    phoneText.textContent = 'Scannez à nouveau le QR code affiché sur l’écran.';
  }
}

async function pollState() {
  try {
    const sessionQuery = currentSessionId ? `?session=${encodeURIComponent(currentSessionId)}&poll=1` : '';
    const response = await fetch(`/api/state${sessionQuery}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`State read failed: ${response.status}`);
    const state = await response.json();
    if (Number.isInteger(state.revision) && state.revision >= currentRevision) {
      currentRevision = state.revision;
      if (Number.isInteger(state.index) && state.index !== currentIndex) {
        setSlide(state.index, false);
      }
    }
    setConnectionStatus(true);
  } catch {
    setConnectionStatus(false);
  }
}

window.setInterval(pollState, 400);
void pollState();

if (!isPhone) {
  window.setInterval(() => {
    if (currentSessionId) void createScreenSession(currentSessionId);
  }, 5 * 60 * 1000);
}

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
