# Stillness — Meditation Timer PWA

**Live app:** https://mindfulnesstimer.org

A serene, mobile-first Progressive Web App for meditation built with zero-dependency vanilla HTML, CSS, and JavaScript. Designed in a low-glare dark mode to avoid disturbing dimly lit meditation sessions.

## Features

- **Distraction-Free Dark Mode**: Deep midnight palette with soft warm-amber accents. Configuration cards smoothly collapse once a session begins so only the progress ring, countdown, and minimal controls remain visible.
- **Flexible Durations**: One-tap presets (`5m`, `10m`, `15m`, `20m`, `30m`) plus a custom minutes & seconds picker (from 1 second up to 180 minutes).
- **Drift-Free Countdown**: Tracks wall-clock target timestamps rather than interval ticks so background tab throttling won't cause time drift.
- **4 Synthesized Offline Chimes**: Pure Web Audio API synthesis (no external audio files required):
  - Tibetan Singing Bowl
  - Temple Bell
  - Soft Wind Chime
  - Crystal Bowl
- **Sound Preview & Volume Control**: Test any chime before starting, adjust volume smoothly (`0%`–`100%`), or toggle mute.
- **Optional Starting Chime**: Toggle a gentler opening tone when starting a fresh session (stays silent when resuming from pause).
- **Mobile-First PWA**:
  - Offline-first app-shell caching via Service Worker (`sw.js`)
  - Installable Web App Manifest (`manifest.webmanifest`) and PNG/SVG icons
  - Graceful Screen Wake Lock support to prevent unexpected screen dimming during active sessions
  - Automatic preference persistence in `localStorage`

## Project Structure

```text
meditation-timer/
├── index.html            # Semantic HTML5 shell and PWA metadata
├── styles.css            # Mobile-first dark-mode styles and animations
├── audio.js              # Web Audio API chime synthesizer and mobile unlock
├── app.js                # Timer state machine, UI bindings, Wake Lock, persistence
├── manifest.webmanifest  # PWA manifest for Android/iOS installation
├── sw.js                 # Offline-first Service Worker
└── icons/
    ├── icon.svg
    ├── icon-192.png
    ├── icon-512.png
    └── apple-touch-icon.png
```

## Running Locally

No build step or package installation is required. Serve the project directory over HTTP so the Service Worker and PWA manifest work properly:

```bash
# Using Python
python3 -m http.server 4173

# Or using Node.js
npx serve . -l 4173
```

Then open `http://localhost:4173` in your browser.

## Installing on Mobile

Visit https://mindfulnesstimer.org on your phone (or deploy to your own HTTPS static host), then:

- **iOS (Safari)**: Tap the **Share** button → **Add to Home Screen**.
- **Android (Chrome)**: Tap the browser menu → **Install app** / **Add to Home screen**.

## License

This project is licensed under the [MIT License](LICENSE).
