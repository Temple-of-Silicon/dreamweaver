// Dreamweaver - Solfeggio Frequency Soundscape Generator

// Frequency definitions
const FREQUENCIES = {
  432: { name: 'Natural Tuning', description: 'Deep calm, sleep onset' },
  528: { name: 'Miracle Tone', description: 'Healing, reduce cortisol' }
};

// Mode configurations
const MODES = {
  drift: {
    name: 'Drift Off',
    frequencies: [432],
    gains: [1.0]
  },
  heal: {
    name: 'Deep Heal',
    frequencies: [528],
    gains: [1.0]
  },
  full: {
    name: 'Full Night',
    frequencies: [432, 528],
    gains: [0.6, 0.4]
  }
};

// State
let audioContext = null;
let masterGain = null;
let oscillators = [];
let brownNoiseNode = null;
let brownNoiseGain = null;
let isPlaying = false;
let currentMode = 'drift';
let timerMinutes = 0; // 0 = all night
let timerInterval = null;
let timerEndTime = null;

// Fade duration in seconds
const FADE_DURATION = 3;

// DOM Elements
const playBtn = document.getElementById('playBtn');
const visualizer = document.querySelector('.visualizer');
const modeBtns = document.querySelectorAll('.mode-btn');
const timerBtns = document.querySelectorAll('.timer-btn');
const timerDisplay = document.getElementById('timerDisplay');
const volumeSlider = document.getElementById('volume');
const brownNoiseToggle = document.getElementById('brownNoise');
const themeBtn = document.getElementById('themeBtn');

// Initialize Audio Context (must be triggered by user interaction)
function initAudio() {
  if (audioContext) return;
  
  audioContext = new (window.AudioContext || window.webkitAudioContext)();
  
  // Master gain node
  masterGain = audioContext.createGain();
  masterGain.gain.value = volumeSlider.value / 100;
  masterGain.connect(audioContext.destination);
}

// Create oscillator with smooth envelope
function createOscillator(frequency, gainValue) {
  const osc = audioContext.createOscillator();
  const oscGain = audioContext.createGain();
  
  // Use sine wave for pure, calming tones
  osc.type = 'sine';
  osc.frequency.value = frequency;
  
  // Start with zero gain for fade-in
  oscGain.gain.value = 0;
  
  osc.connect(oscGain);
  oscGain.connect(masterGain);
  
  osc.start();
  
  // Gentle fade in
  oscGain.gain.linearRampToValueAtTime(gainValue * 0.3, audioContext.currentTime + FADE_DURATION);
  
  return { oscillator: osc, gain: oscGain, targetGain: gainValue * 0.3 };
}

// Brown noise generator using AudioWorklet pattern (simpler fallback with buffer)
function createBrownNoise() {
  const bufferSize = 2 * audioContext.sampleRate;
  const buffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
  const output = buffer.getChannelData(0);
  
  let lastOut = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    output[i] = (lastOut + (0.02 * white)) / 1.02;
    lastOut = output[i];
    output[i] *= 3.5; // Boost volume
  }
  
  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  
  const gain = audioContext.createGain();
  gain.gain.value = 0;
  
  source.connect(gain);
  gain.connect(masterGain);
  source.start();
  
  return { source, gain };
}

// Start playback
function startPlayback() {
  initAudio();
  
  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }
  
  const mode = MODES[currentMode];
  
  // Create oscillators for current mode
  oscillators = mode.frequencies.map((freq, i) => {
    return createOscillator(freq, mode.gains[i]);
  });
  
  // Create brown noise if enabled
  if (brownNoiseToggle.checked) {
    const bn = createBrownNoise();
    brownNoiseNode = bn.source;
    brownNoiseGain = bn.gain;
    brownNoiseGain.gain.linearRampToValueAtTime(0.15, audioContext.currentTime + FADE_DURATION);
  }
  
  isPlaying = true;
  visualizer.classList.add('playing');
  
  // Start timer if set
  if (timerMinutes > 0) {
    startTimer();
  }
}

// Stop playback with fade out
function stopPlayback() {
  if (!audioContext) return;
  
  const fadeOutTime = audioContext.currentTime + FADE_DURATION;
  
  // Fade out all oscillators
  oscillators.forEach(({ oscillator, gain }) => {
    gain.gain.linearRampToValueAtTime(0, fadeOutTime);
    oscillator.stop(fadeOutTime + 0.1);
  });
  oscillators = [];
  
  // Fade out brown noise
  if (brownNoiseGain) {
    brownNoiseGain.gain.linearRampToValueAtTime(0, fadeOutTime);
    if (brownNoiseNode) {
      brownNoiseNode.stop(fadeOutTime + 0.1);
    }
    brownNoiseNode = null;
    brownNoiseGain = null;
  }
  
  isPlaying = false;
  visualizer.classList.remove('playing');
  
  // Clear timer
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    timerEndTime = null;
    timerDisplay.textContent = '';
  }
}

// Toggle playback
function togglePlayback() {
  if (isPlaying) {
    stopPlayback();
  } else {
    startPlayback();
  }
}

// Change mode
function setMode(mode) {
  if (currentMode === mode) return;
  
  currentMode = mode;
  
  // Update UI
  modeBtns.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });
  
  // If playing, restart with new mode
  if (isPlaying) {
    // Quick crossfade
    const oldOscillators = oscillators;
    const oldBrownNoise = brownNoiseNode;
    const oldBrownGain = brownNoiseGain;
    
    const modeConfig = MODES[mode];
    
    // Create new oscillators
    oscillators = modeConfig.frequencies.map((freq, i) => {
      return createOscillator(freq, modeConfig.gains[i]);
    });
    
    // Fade out old oscillators
    const fadeOutTime = audioContext.currentTime + 1;
    oldOscillators.forEach(({ oscillator, gain }) => {
      gain.gain.linearRampToValueAtTime(0, fadeOutTime);
      oscillator.stop(fadeOutTime + 0.1);
    });
  }
}

// Timer functions
function startTimer() {
  timerEndTime = Date.now() + timerMinutes * 60 * 1000;
  updateTimerDisplay();
  
  timerInterval = setInterval(() => {
    if (Date.now() >= timerEndTime) {
      stopPlayback();
    } else {
      updateTimerDisplay();
    }
  }, 1000);
}

function updateTimerDisplay() {
  if (!timerEndTime) {
    timerDisplay.textContent = '';
    return;
  }
  
  const remaining = Math.max(0, timerEndTime - Date.now());
  const hours = Math.floor(remaining / (1000 * 60 * 60));
  const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((remaining % (1000 * 60)) / 1000);
  
  if (hours > 0) {
    timerDisplay.textContent = `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  } else {
    timerDisplay.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }
}

function setTimer(minutes) {
  timerMinutes = minutes;
  
  // Update UI
  timerBtns.forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.time) === minutes);
  });
  
  // Reset current timer if playing
  if (isPlaying && timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    
    if (minutes > 0) {
      startTimer();
    } else {
      timerDisplay.textContent = '';
      timerEndTime = null;
    }
  }
}

// Volume control
function setVolume(value) {
  if (masterGain) {
    masterGain.gain.linearRampToValueAtTime(value / 100, audioContext.currentTime + 0.1);
  }
}

// Brown noise toggle
function toggleBrownNoise() {
  if (!isPlaying) return;
  
  if (brownNoiseToggle.checked) {
    // Add brown noise
    const bn = createBrownNoise();
    brownNoiseNode = bn.source;
    brownNoiseGain = bn.gain;
    brownNoiseGain.gain.linearRampToValueAtTime(0.15, audioContext.currentTime + FADE_DURATION);
  } else {
    // Remove brown noise
    if (brownNoiseGain) {
      brownNoiseGain.gain.linearRampToValueAtTime(0, audioContext.currentTime + FADE_DURATION);
      if (brownNoiseNode) {
        brownNoiseNode.stop(audioContext.currentTime + FADE_DURATION + 0.1);
      }
      brownNoiseNode = null;
      brownNoiseGain = null;
    }
  }
}

// Theme toggle
function toggleTheme() {
  const html = document.documentElement;
  const currentTheme = html.getAttribute('data-theme');
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', newTheme);
  localStorage.setItem('dreamweaver-theme', newTheme);
  
  // Update theme-color meta tag
  const themeColor = newTheme === 'dark' ? '#0d0d0f' : '#f5f2eb';
  document.querySelector('meta[name="theme-color"]').setAttribute('content', themeColor);
}

// Initialize theme from localStorage
function initTheme() {
  const savedTheme = localStorage.getItem('dreamweaver-theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);
  
  const themeColor = savedTheme === 'dark' ? '#0d0d0f' : '#f5f2eb';
  document.querySelector('meta[name="theme-color"]').setAttribute('content', themeColor);
}

// Event listeners
playBtn.addEventListener('click', togglePlayback);

modeBtns.forEach(btn => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

timerBtns.forEach(btn => {
  btn.addEventListener('click', () => setTimer(parseInt(btn.dataset.time)));
});

volumeSlider.addEventListener('input', (e) => setVolume(e.target.value));

brownNoiseToggle.addEventListener('change', toggleBrownNoise);

themeBtn.addEventListener('click', toggleTheme);

// Handle visibility change to save battery
document.addEventListener('visibilitychange', () => {
  if (document.hidden && isPlaying) {
    // Keep audio playing but we could reduce processing if needed
  }
});

// Prevent screen from sleeping (if Wake Lock API is available)
let wakeLock = null;

async function requestWakeLock() {
  if ('wakeLock' in navigator && isPlaying) {
    try {
      wakeLock = await navigator.wakeLock.request('screen');
    } catch (err) {
      // Wake lock failed, but audio will still play
    }
  }
}

async function releaseWakeLock() {
  if (wakeLock) {
    await wakeLock.release();
    wakeLock = null;
  }
}

// Update wake lock on play/pause
const originalStart = startPlayback;
const originalStop = stopPlayback;

// Register service worker for PWA
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // Service worker registration failed
  });
}

// Initialize
initTheme();
