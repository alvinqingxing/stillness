(() => {
  const STORAGE_KEY = 'stillness_prefs_v1';
  const RING_RADIUS = 116;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
  const MIN_DURATION_SEC = 1;
  const MAX_DURATION_SEC = 180 * 60; // 180 minutes
  const PRESET_MINUTES = [5, 10, 15, 20, 30];
  const VALID_SOUNDS = ['singing-bowl', 'temple-bell', 'wind-chime', 'crystal-bowl'];
  const DEFAULT_TITLE = 'Stillness — Meditation Timer';

  const els = {
    app: document.getElementById('app'),
    ringProgress: document.getElementById('ring-progress'),
    timerDisplay: document.getElementById('timer-display'),
    timerStatus: document.getElementById('timer-status'),
    durationHint: document.getElementById('duration-hint'),
    presetChips: Array.from(document.querySelectorAll('.preset-chip')),
    customPresetBtn: document.getElementById('custom-preset-btn'),
    customDrawer: document.getElementById('custom-duration-drawer'),
    customMinutes: document.getElementById('custom-minutes'),
    customSeconds: document.getElementById('custom-seconds'),
    stepperBtns: Array.from(document.querySelectorAll('.stepper-btn')),
    soundSelect: document.getElementById('sound-select'),
    previewBtn: document.getElementById('preview-btn'),
    muteBtn: document.getElementById('mute-btn'),
    volumeIconOn: document.getElementById('volume-icon-on'),
    volumeIconOff: document.getElementById('volume-icon-off'),
    volumeSlider: document.getElementById('volume-slider'),
    volumeValue: document.getElementById('volume-value'),
    startChimeToggle: document.getElementById('start-chime-toggle'),
    primaryBtn: document.getElementById('primary-btn'),
    resetBtn: document.getElementById('reset-btn'),
    installBtn: document.getElementById('install-btn'),
    iosInstallDialog: document.getElementById('ios-install-dialog'),
    iosInstallClose: document.getElementById('ios-install-close')
  };

  const state = {
    phase: 'idle', // 'idle' | 'running' | 'paused' | 'completed'
    durationSec: 600,
    isCustom: false,
    sound: 'singing-bowl',
    volume: 75,
    lastNonZeroVolume: 75,
    startChime: false,
    remainingMs: 600 * 1000,
    endTimestamp: 0,
    tickHandle: null,
    previewHandle: null,
    wakeLock: null
  };

  function loadPreferences() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);

      if (typeof saved.durationSec === 'number' && Number.isFinite(saved.durationSec)) {
        state.durationSec = clamp(Math.round(saved.durationSec), MIN_DURATION_SEC, MAX_DURATION_SEC);
      }
      if (typeof saved.isCustom === 'boolean') {
        state.isCustom = saved.isCustom;
      } else {
        state.isCustom = !isStandardPreset(state.durationSec);
      }
      if (typeof saved.sound === 'string' && VALID_SOUNDS.includes(saved.sound)) {
        state.sound = saved.sound;
      }
      if (typeof saved.volume === 'number' && Number.isFinite(saved.volume)) {
        state.volume = clamp(Math.round(saved.volume), 0, 100);
        if (state.volume > 0) {
          state.lastNonZeroVolume = state.volume;
        }
      }
      if (typeof saved.startChime === 'boolean') {
        state.startChime = saved.startChime;
      }
    } catch {
      // Ignore storage read errors in restricted contexts
    }

    state.remainingMs = state.durationSec * 1000;
  }

  function savePreferences() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          durationSec: state.durationSec,
          isCustom: state.isCustom,
          sound: state.sound,
          volume: state.volume,
          startChime: state.startChime
        })
      );
    } catch {
      // Ignore storage write errors
    }
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function isStandardPreset(sec) {
    return sec % 60 === 0 && PRESET_MINUTES.includes(sec / 60);
  }

  function formatTime(totalSeconds) {
    const safeSec = Math.max(0, Math.floor(totalSeconds));
    const hrs = Math.floor(safeSec / 3600);
    const mins = Math.floor((safeSec % 3600) / 60);
    const secs = safeSec % 60;

    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function formatDurationHint(sec) {
    const mins = Math.floor(sec / 60);
    const remSec = sec % 60;
    if (mins > 0 && remSec > 0) return `${mins}m ${remSec}s`;
    if (mins > 0) return `${mins} min`;
    return `${remSec} sec`;
  }

  function setRingProgress(fraction) {
    const clamped = clamp(fraction, 0, 1);
    const offset = RING_CIRCUMFERENCE * (1 - clamped);
    els.ringProgress.style.strokeDashoffset = offset.toFixed(2);
  }

  function syncVolumeUI() {
    const vol = state.volume;
    els.volumeSlider.value = String(vol);
    els.volumeSlider.style.setProperty('--volume-pct', `${vol}%`);
    els.volumeValue.textContent = `${vol}%`;

    const muted = vol === 0;
    els.muteBtn.setAttribute('aria-pressed', String(muted));
    els.muteBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    els.volumeIconOn.hidden = muted;
    els.volumeIconOff.hidden = !muted;

    if (window.MeditationAudio) {
      window.MeditationAudio.setVolume(vol / 100);
    }
  }

  function syncDurationUI() {
    const mins = Math.floor(state.durationSec / 60);
    const secs = state.durationSec % 60;

    els.customMinutes.value = String(mins);
    els.customSeconds.value = String(secs);
    els.durationHint.textContent = formatDurationHint(state.durationSec);

    els.presetChips.forEach((chip) => {
      const isCustomBtn = chip.dataset.custom === 'true';
      let active = false;
      if (isCustomBtn) {
        active = state.isCustom;
      } else {
        const presetSec = Number(chip.dataset.minutes) * 60;
        active = !state.isCustom && presetSec === state.durationSec;
      }
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });

    els.customDrawer.hidden = !state.isCustom;

    if (state.phase === 'idle') {
      state.remainingMs = state.durationSec * 1000;
      els.timerDisplay.textContent = formatTime(state.durationSec);
      setRingProgress(1);
    }
  }

  function syncPhaseUI() {
    els.app.dataset.state = state.phase;

    switch (state.phase) {
      case 'idle':
        els.timerStatus.textContent = 'Ready';
        els.primaryBtn.textContent = 'Start';
        els.resetBtn.hidden = true;
        els.timerDisplay.textContent = formatTime(state.durationSec);
        setRingProgress(1);
        document.title = DEFAULT_TITLE;
        break;

      case 'running':
        els.timerStatus.textContent = 'Breathe';
        els.primaryBtn.textContent = 'Pause';
        els.resetBtn.textContent = 'Reset';
        els.resetBtn.hidden = false;
        break;

      case 'paused':
        els.timerStatus.textContent = 'Paused';
        els.primaryBtn.textContent = 'Resume';
        els.resetBtn.textContent = 'Reset';
        els.resetBtn.hidden = false;
        document.title = `Paused · ${formatTime(Math.ceil(state.remainingMs / 1000))} · Stillness`;
        break;

      case 'completed':
        els.timerStatus.textContent = 'Session Complete';
        els.primaryBtn.textContent = 'Done';
        els.resetBtn.textContent = 'Repeat';
        els.resetBtn.hidden = false;
        els.timerDisplay.textContent = '00:00';
        setRingProgress(1);
        document.title = 'Complete · Stillness';
        break;
    }
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator) || state.wakeLock) return;
    try {
      state.wakeLock = await navigator.wakeLock.request('screen');
      state.wakeLock.addEventListener('release', () => {
        state.wakeLock = null;
      });
    } catch {
      // Wake lock can fail if battery saver is active or tab isn't visible
    }
  }

  async function releaseWakeLock() {
    if (!state.wakeLock) return;
    const lock = state.wakeLock;
    state.wakeLock = null;
    try {
      await lock.release();
    } catch {
      // Ignore release errors
    }
  }

  function clearTick() {
    if (state.tickHandle !== null) {
      clearInterval(state.tickHandle);
      state.tickHandle = null;
    }
  }

  function updateRunningDisplay() {
    const totalMs = state.durationSec * 1000;
    const displaySec = Math.ceil(state.remainingMs / 1000);
    const formatted = formatTime(displaySec);
    els.timerDisplay.textContent = formatted;
    setRingProgress(totalMs > 0 ? state.remainingMs / totalMs : 0);
    document.title = `${formatted} · Stillness`;
  }

  function tick() {
    if (state.phase !== 'running') return;

    const now = Date.now();
    state.remainingMs = Math.max(0, state.endTimestamp - now);

    if (state.remainingMs <= 0) {
      completeSession();
      return;
    }

    updateRunningDisplay();
  }

  function startFreshSession() {
    if (window.MeditationAudio) {
      window.MeditationAudio.unlock();
    }

    clearPreviewIndicator();
    clearTick();

    state.remainingMs = state.durationSec * 1000;
    state.endTimestamp = Date.now() + state.remainingMs;
    state.phase = 'running';

    syncPhaseUI();
    updateRunningDisplay();
    requestWakeLock();

    if (state.startChime && state.volume > 0 && window.MeditationAudio) {
      window.MeditationAudio.play(state.sound, {
        volume: state.volume / 100,
        gentle: true
      });
    }

    state.tickHandle = setInterval(tick, 100);
  }

  function pauseSession() {
    if (state.phase !== 'running') return;
    state.remainingMs = Math.max(0, state.endTimestamp - Date.now());
    clearTick();
    state.phase = 'paused';
    syncPhaseUI();
    releaseWakeLock();
  }

  function resumeSession() {
    if (state.phase !== 'paused') return;
    if (window.MeditationAudio) {
      window.MeditationAudio.unlock();
    }

    clearTick();
    state.endTimestamp = Date.now() + state.remainingMs;
    state.phase = 'running';
    syncPhaseUI();
    updateRunningDisplay();
    requestWakeLock();
    state.tickHandle = setInterval(tick, 100);
  }

  function completeSession() {
    clearTick();
    state.remainingMs = 0;
    state.phase = 'completed';
    syncPhaseUI();
    releaseWakeLock();

    if (state.volume > 0 && window.MeditationAudio) {
      window.MeditationAudio.play(state.sound, {
        volume: state.volume / 100,
        gentle: false
      });
    }
  }

  function resetToIdle() {
    clearTick();
    if (window.MeditationAudio) {
      window.MeditationAudio.stop();
    }
    state.phase = 'idle';
    state.remainingMs = state.durationSec * 1000;
    syncPhaseUI();
    releaseWakeLock();
  }

  function clearPreviewIndicator() {
    if (state.previewHandle !== null) {
      clearTimeout(state.previewHandle);
      state.previewHandle = null;
    }
    els.previewBtn.classList.remove('is-playing');
  }

  function previewSound() {
    if (!window.MeditationAudio) return;
    window.MeditationAudio.unlock();

    if (state.volume === 0) {
      // Gently restore volume if user taps preview while muted
      state.volume = state.lastNonZeroVolume || 65;
      syncVolumeUI();
      savePreferences();
    }

    clearPreviewIndicator();
    els.previewBtn.classList.add('is-playing');
    const ms = window.MeditationAudio.play(state.sound, {
      volume: state.volume / 100,
      gentle: false
    });

    state.previewHandle = setTimeout(() => {
      els.previewBtn.classList.remove('is-playing');
      state.previewHandle = null;
    }, Math.min(ms || 2000, 2600));
  }

  function updateCustomDurationFromInputs() {
    const rawMin = parseInt(els.customMinutes.value, 10);
    const rawSec = parseInt(els.customSeconds.value, 10);
    const mins = Number.isNaN(rawMin) ? 0 : clamp(rawMin, 0, 180);
    const secs = Number.isNaN(rawSec) ? 0 : clamp(rawSec, 0, 59);

    let total = mins * 60 + secs;
    if (total < MIN_DURATION_SEC) {
      total = MIN_DURATION_SEC;
    } else if (total > MAX_DURATION_SEC) {
      total = MAX_DURATION_SEC;
    }

    state.durationSec = total;
    state.isCustom = true;
    syncDurationUI();
    savePreferences();
  }

  function bindEvents() {
    // Preset duration chips
    els.presetChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        if (state.phase !== 'idle') return;
        if (chip.dataset.custom === 'true') {
          state.isCustom = true;
          syncDurationUI();
          savePreferences();
          els.customMinutes.focus();
          return;
        }
        const mins = Number(chip.dataset.minutes);
        state.durationSec = mins * 60;
        state.isCustom = false;
        syncDurationUI();
        savePreferences();
      });
    });

    // Custom duration steppers
    els.stepperBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.phase !== 'idle') return;
        const unit = btn.dataset.step;
        const delta = Number(btn.dataset.delta);

        let mins = Math.floor(state.durationSec / 60);
        let secs = state.durationSec % 60;

        if (unit === 'min') {
          mins = clamp(mins + delta, 0, 180);
          if (mins === 180) secs = 0;
        } else {
          secs += delta;
          if (secs >= 60) {
            secs -= 60;
            mins = clamp(mins + 1, 0, 180);
          } else if (secs < 0) {
            if (mins > 0) {
              secs += 60;
              mins -= 1;
            } else {
              secs = 0;
            }
          }
        }

        state.durationSec = clamp(mins * 60 + secs, MIN_DURATION_SEC, MAX_DURATION_SEC);
        state.isCustom = true;
        syncDurationUI();
        savePreferences();
      });
    });

    [els.customMinutes, els.customSeconds].forEach((input) => {
      input.addEventListener('change', updateCustomDurationFromInputs);
      input.addEventListener('blur', updateCustomDurationFromInputs);
    });

    // Sound selector
    els.soundSelect.addEventListener('change', () => {
      state.sound = els.soundSelect.value;
      savePreferences();
    });

    // Preview button
    els.previewBtn.addEventListener('click', previewSound);

    // Volume slider
    els.volumeSlider.addEventListener('input', () => {
      const val = clamp(parseInt(els.volumeSlider.value, 10) || 0, 0, 100);
      state.volume = val;
      if (val > 0) {
        state.lastNonZeroVolume = val;
      }
      syncVolumeUI();
      savePreferences();
    });

    // Mute toggle
    els.muteBtn.addEventListener('click', () => {
      if (state.volume > 0) {
        state.lastNonZeroVolume = state.volume;
        state.volume = 0;
      } else {
        state.volume = state.lastNonZeroVolume || 75;
      }
      syncVolumeUI();
      savePreferences();
    });

    // Optional starting chime toggle
    els.startChimeToggle.addEventListener('change', () => {
      state.startChime = els.startChimeToggle.checked;
      savePreferences();
    });

    // Primary action button (Start / Pause / Resume / Done)
    els.primaryBtn.addEventListener('click', () => {
      switch (state.phase) {
        case 'idle':
          startFreshSession();
          break;
        case 'running':
          pauseSession();
          break;
        case 'paused':
          resumeSession();
          break;
        case 'completed':
          resetToIdle();
          break;
      }
    });

    // Secondary action button (Reset / Repeat)
    els.resetBtn.addEventListener('click', () => {
      if (state.phase === 'completed') {
        startFreshSession();
      } else {
        resetToIdle();
      }
    });

    // Sync countdown and re-acquire Wake Lock when returning to foreground
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.phase === 'running') {
        tick();
        requestWakeLock();
      }
    });
  }

  function setupInstallPrompt() {
    if (!els.installBtn) return;

    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const isStandalone = () => standaloneQuery.matches || window.navigator.standalone === true;
    const isIos = () =>
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    let deferredPrompt = null;

    const updateInstallVisibility = () => {
      if (isStandalone()) {
        els.installBtn.hidden = true;
        return;
      }
      els.installBtn.hidden = !(deferredPrompt || isIos());
    };

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredPrompt = event;
      updateInstallVisibility();
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      els.installBtn.hidden = true;
    });

    if (typeof standaloneQuery.addEventListener === 'function') {
      standaloneQuery.addEventListener('change', updateInstallVisibility);
    }

    els.installBtn.addEventListener('click', async () => {
      if (deferredPrompt) {
        const promptEvent = deferredPrompt;
        deferredPrompt = null;
        try {
          await promptEvent.prompt();
          const { outcome } = await promptEvent.userChoice;
          if (outcome === 'accepted') {
            els.installBtn.hidden = true;
          } else {
            updateInstallVisibility();
          }
        } catch {
          updateInstallVisibility();
        }
        return;
      }

      if (isIos() && els.iosInstallDialog && typeof els.iosInstallDialog.showModal === 'function') {
        els.iosInstallDialog.showModal();
      }
    });

    if (els.iosInstallClose && els.iosInstallDialog) {
      els.iosInstallClose.addEventListener('click', () => {
        els.iosInstallDialog.close();
      });
      els.iosInstallDialog.addEventListener('click', (event) => {
        if (event.target === els.iosInstallDialog) {
          els.iosInstallDialog.close();
        }
      });
    }

    updateInstallVisibility();
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  function init() {
    els.ringProgress.style.strokeDasharray = RING_CIRCUMFERENCE.toFixed(3);
    loadPreferences();
    els.soundSelect.value = state.sound;
    els.startChimeToggle.checked = state.startChime;
    syncVolumeUI();
    syncDurationUI();
    syncPhaseUI();
    bindEvents();
    setupInstallPrompt();
    registerServiceWorker();
  }

  init();
})();
