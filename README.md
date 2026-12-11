# Fliq – A Floating Desktop Flipclock ⏳

<div align="center">
  <img src="https://github.com/Dav1d-Fn/desktop-flipclock/assets/28605357/ba2a5423-5064-40f9-94a0-5d2849336b0a" alt="Flipclock GIF">
</div>

---

## Overview 📋

**Fliq** is a sleek, customizable desktop clock that displays the current time in a retro flip clock style.  
Built with [React](https://reactjs.org/) and [Tauri v2](https://v2.tauri.app/), it's fast, lightweight, and privacy-friendly.

---

## Features ✨

- 🖌️ **Fully Customizable Layout** via Template Tags  
  Combine dynamic elements using intuitive placeholders:
  - `$TIME(HH:mm:ss)` – classic digital time
  - `$FLIPTIME(HH:mm)` – retro flip clock style
  - `$WEATHER(tempEmoji)` – weather info with emoji and temperature
  - `$TEXT(My custom text)` – static custom text
  - `$WEATHER(nextSun)` – next sunrise or sunset with time

- 🌍 **Multilingual Interface**  
  Switch between:
  - English, Deutsch, Français, Español, Italiano, Русский, 中文, 日本語, Svenska, Polski  
  Don't see your language? [Open an issue](https://github.com/Dav1d-Fn/Fliq-Desktop-Flipclock/issues) or contribute a translation – it's always welcome!

- 🌤️ **Weather & Sun Data**  
  - Live weather info via [wttr.in](https://wttr.in)
  - Optional US temperatures from the nearest [National Weather Service](https://www.weather.gov/documentation/services-web-api) station
  - Sunrise and sunset times via [sunrise-sunset.org](https://sunrise-sunset.org/api)
  - Updates automatically in the background

- ⚙️ **Additional Settings**  
  - Font selection (from system fonts)
  - Customizable font size, spacing, border radius, and background
  - Autostart on system boot
  - Hide from taskbar
  - Always-on-top toggle

---

## Installation 💻

### Windows 🪟

1. Download the latest `.exe` installer from the [Releases](https://github.com/Dav1d-Fn/Fliq-Desktop-Flipclock/releases) page.
2. Run the installer and follow the on-screen instructions.

---

## Example Templates 🧩

```
$FLIPTIME(HH:mm) $TEXT(—) $WEATHER(tempEmoji)
```

---

## Dependencies 📦

Fliq is built on the shoulders of great open-source projects:

- [Day.js](https://github.com/iamkun/dayjs) – Fast, modern alternative to Moment.js.
- [Mantine](https://github.com/mantinedev/mantine) – Modern React UI components.
- [Jotai](https://github.com/pmndrs/jotai) – Minimalist global state management.
- [wttr.in](https://github.com/chubin/wttr.in) – Weather data via HTTP (no API key required).
- [api.weather.gov](https://www.weather.gov/documentation/services-web-api) – US station observations (no API key required).
- [sunrise-sunset.org](https://sunrise-sunset.org/api) – Free sunrise & sunset time API.

---

## Upcoming Updates 🛠️

Here’s a glimpse at what’s coming:

- 🐧 **Linux & macOS Support**
- 🎨 **Additional Clock Styles** and layouts
- 📅 **Calendar Integration** – events & reminders
- ✅ **Task Support** – simple to-dos directly on the clock

---

## Donations 💖

If you enjoy using Fliq and want to support its development, you can buy me a coffee:

[![ko-fi](https://www.ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/davidfn)

---

## Feedback & Contributions

Found a bug or have a feature idea?  
Feel free to [open an issue](https://github.com/Dav1d-Fn/Fliq-Desktop-Flipclock/issues) or reach out!

---

Thank you for using Fliq 🙌 

## Development and verification

Requires Node.js 22.12+ (or a compatible newer LTS), Rust, and the Windows Tauri build prerequisites.

- `npm ci` — install the locked frontend dependencies.
- `npm test` — run settings, clock, renderer, and weather regression tests.
- `npm run test:browser` — exercise the real renderer in installed Microsoft Edge, including midnight transitions and cleanup. Uses a temporary Vite server on port 1428.
- `npm run build` — type-check and build both frontend windows.
- `cargo build --release --locked --manifest-path src-tauri/Cargo.toml` — build the native executable after the frontend build.

The clock uses CSS flip animations that run only when a character changes, with reduced-motion support. One owned wall-clock timer updates visible content and resynchronizes after time changes. Weather runs only for visible weather tokens, caches results for ten minutes, aborts obsolete requests, and retries failures after a minute. Settings imports are fully validated before writes; invalid saved settings fall back to defaults.

Settings remain under the existing app identifier and localStorage keys. The former weather/sun cache entries are ignored; the new cache stores raw weather and numeric sun timestamps separately from preferences. Windows screensaver modes are not implemented yet.
