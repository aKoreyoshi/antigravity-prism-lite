<div align="center">

<img src="assets/logo.svg" width="88" height="88" alt="antigravity-prism-lite logo" />

# antigravity-prism-lite

A lightweight, reversible theme plugin for Google Antigravity 2.0 Desktop, with a quick read-only view of your remaining quota and reset timer.

[简体中文](./README.md) · **English**

<p>
  <a href="https://github.com/aKoreyoshi/antigravity-prism-lite/releases"><img src="https://img.shields.io/badge/Release-v2.2.0-3b82f6?style=flat-square" alt="Release v2.2.0" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.0-16a34a?style=flat-square" alt="Node.js >= 22" />
  <img src="https://img.shields.io/badge/Dependencies-0-0f172a?style=flat-square" alt="Zero Runtime Dependencies" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-1e293b?style=flat-square" alt="Platform" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-7c3aed?style=flat-square" alt="MIT License" /></a>
</p>

[Themes](#themes) · [Custom Wallpaper](#custom-wallpaper) · [Home Card & Interactions](#home-card--interactions) · [Prism Dock & Quota](#prism-dock--quota) · [Install & Uninstall](#install--uninstall) · [Changelog](./CHANGELOG.md)

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.webp" />
  <source media="(prefers-color-scheme: light)" srcset="docs/media/hero-light.webp" />
  <img src="docs/media/hero-dark.webp" width="100%" alt="antigravity-prism-lite live desktop screenshot" />
</picture>

<sub>Real desktop captures with only the left personal conversation list removed.</sub>

</div>

---

## Why I Built This

Antigravity ships with just basic Light and Dark modes, which gets tiring during long coding sessions. I also wanted a quick way to glance at my 5-hour / weekly quota and reset countdown without installing a heavy all-in-one suite, patching `app.asar`, or touching OAuth credentials.

`antigravity-prism-lite` keeps things simple and clean:

- Built on pure Node.js 22+ with **zero external npm runtime dependencies**;
- Never modifies `app.asar`, never hooks `fetch`/`XHR`, never reads credentials or cookies;
- Every feature channel can be toggled independently (`0 B` injected when off);
- Disabling or uninstalling cleanly restores stock Antigravity appearance and shortcuts.

---

## Themes

Ships with 4 curated dark/light themes (with 5 additional palettes kept in `src/themes/` for future expansion):

<p align="center">
  <img src="docs/media/themes-gallery.webp" width="100%" alt="Live comparison of the four curated themes" />
</p>

| Theme | ID | Style | Notes |
| :--- | :--- | :--- | :--- |
| **Obsidian Night** (黑曜深蓝) | `obsidian-night` | Dark · Subtle Glass | Cool dark canvas with icy blue accents for night coding |
| **Starlight Ceramic** (星釉深夜) | `ceramic-deep-night` | Dark · Matte Ceramic | Low-glare deep indigo surface with soft lavender highlights |
| **Daylight Crystal** (晴空水晶) | `daylight-crystal` | Light · Clear Glass | Clean cool porcelain white with crisp azure accents |
| **Lilac Mint** (丁香薄荷) | `ceramic-lilac-mint` | Light · Matte Ceramic | Soft lilac matte canvas with violet and mint accents |

Switching themes in Prism Dock runs a smooth radial transition from your click point and syncs Antigravity's native Light/Dark mode automatically. Switching Antigravity's own native Appearance setting also maps cleanly back to **Daylight Crystal** (Light) or **Obsidian Night** (Dark). Click **Restore Default** anytime to go straight back to stock styling.

<p align="center">
  <img src="docs/media/themes-switch.webp" width="100%" alt="Live recording of switching across all four themes in Prism Dock" />
</p>

---

## Custom Wallpaper

Wallpaper works in an **exclusive mode**: enabling it pauses the 4 plugin themes so you can freely switch Antigravity's native Light / Dark polarity directly inside Prism Dock. Disabling or clearing the wallpaper automatically restores your last active plugin theme while remembering your wallpaper settings.

<p align="center">
  <img src="docs/media/wallpaper-dark.webp" width="100%" alt="Custom wallpaper in Native Dark mode with nonlinear fade" />
</p>

<p align="center">
  <img src="docs/media/wallpaper-light.webp" width="100%" alt="Custom wallpaper in Native Light mode with frosted sidebar" />
</p>

A few details built to keep text legible:
- **Bottom nonlinear fade + top-arc subtle veil**: Centers artwork naturally over the main pane, fades cleanly into the native background behind the composer, and keeps titlebar icons readable without darkening the center of the image.
- **Frosted left sidebar**: Keeps roughly 80% native background with a soft blur so conversation titles stay sharp while letting the wallpaper bleed gently through.
- **Flexible controls & safe local CSS**: Supports `JPG / PNG / WebP / GIF / AVIF` served locally over loopback (with magic-byte checks and sensitive-directory blocking), Full Window / Home Only / Right Pane scope, Top / Center / Bottom anchor, Bottom Fade vs Uniform Veil, plus local Custom CSS (remote `@import` and external `url(...)` are blocked).
- *Note: Animated video wallpaper is not implemented yet and is marked as planned in the panel.*

---

## Home Card & Interactions

Active chat threads stay quiet and uncluttered; subtle interactive touches live mostly on blank new chats and the composer:

<p align="center">
  <img src="docs/media/interactive-effects.webp" width="100%" alt="Live recording of empty-state hover border, cursor matrix, and bottom capsule popover" />
</p>

- **Inline bottom micro-capsule**: Sits cleanly in the composer footer showing current 512K context fill (`input + cache_read + output`), remaining quota, and reset countdown. Click it to pop up detailed per-group quota bars, manual refresh, and quick toggles.
- **Empty-state Home Dashboard**: Centered on new conversations with `Overview / Models / Model Quota` and `All / 30d / 7d` filters — 6 read-only local stats, a 26-week theme-colored heatmap, and an 8-tier book-length equivalent scale. Hides automatically once you start chatting.
- **Low-overhead visual touches**:
  - Faint `0/1` binary ripple on empty new-chat screens that pauses completely when your mouse stops (`0%` idle CPU) and cuts cleanly around the dashboard and composer;
  - Subtle spectrum edge glow tracking your pointer on composer hover, plus a full rotating perimeter highlight while a reply is streaming.
- **Everyday quality-of-life fixes**:
  - **Cross-restart composer drafts**: Automatically saves unsent text per conversation locally (`0600`) and restores it into the editor when you reopen Antigravity; clears once sent or emptied.
  - Smooth alpha-masked conversation viewport fade, soft emerald left-rail inline diffs, sticky fold headers on code blocks over 14 lines, stream focus guard, and lossless sidebar drag sorting.

---

## Prism Dock & Quota

Click the prism icon in Antigravity's top-right titlebar or press **`Alt + Shift + P`** to open the Shadow DOM-isolated **Prism Dock** (floating or pinned):

<p align="center">
  <img src="docs/media/prism-dock-showcase.webp" width="100%" alt="Real Prism Dock panels: Themes, Wallpaper, Dual-Engine Quota, and On-Demand Channels" />
</p>

### Two User-Selectable Quota Engines

| Engine | How It Works | Notes |
| :--- | :--- | :--- |
| **`Renderer-Proxy` (Default)** | Read-only status query inside your active Antigravity renderer | Works out of the box, no extra CLI needed, fast response |
| **Official `agy` CLI** | Calls unmodified `agy usage --json` asynchronously | Independent of frontend internals; requires installing official `agy` CLI (~9s per query, `0 MB` idle) |

Both engines enforce a strict **60-second cooldown guard** and refresh only on low-frequency events (startup, turn completion, reset-timer expiration, window focus, Dock open, and 2-minute active fallback). Untouched 100% 5-hour windows show as **Idle** instead of displaying a misleading rolling countdown.

The Dock also includes a static **Mascot** placeholder tab with zero background overhead, left open for future extension.

---

## Install & Uninstall

### Requirements
- **Google Antigravity 2.0 Desktop** (fully tested on Windows with automatic shortcut patching; macOS & Linux supported)
- **Node.js `>= 22.0.0`** (no `npm install` needed)

### 1. Clone & Install

```bash
git clone https://github.com/aKoreyoshi/antigravity-prism-lite.git
cd antigravity-prism-lite
npm run install:plugin
```

This copies the plugin into Antigravity's standard plugin directory `~/.gemini/config/plugins/antigravity-prism-lite`.

### 2. Restart Antigravity

- **Windows**:
  - The install script finds your existing `Antigravity.exe` shortcuts (Desktop including OneDrive/redirected folders, Start Menu, Taskbar), appends `--remote-debugging-port=0` losslessly, and records a rollback ledger.
  - **Fully quit Antigravity** (check the system tray), then launch it normally from your usual shortcut.
  - If an Antigravity update resets your shortcut, the background sidecar re-patches it automatically and prompts for a 1-click relaunch (or silent relaunch if enabled in Dock).
- **macOS / Linux**:
  - Start Antigravity with `--remote-debugging-port=0`, for example on macOS:
    ```bash
    open -a "Antigravity" --args --remote-debugging-port=0
    ```

### 3. Optional: Official `agy` CLI (for Engine B)

The default `Renderer-Proxy` engine works without extra tools. If you prefer using the official CLI engine:

```powershell
# Windows PowerShell
irm https://antigravity.google/cli/install.ps1 | iex
```

### 4. Uninstall & Rollback

```bash
# Uninstall plugin and restore all patched Windows shortcuts automatically
npm run uninstall:plugin

# Also remove local preferences, custom CSS, and saved drafts:
npm run uninstall:plugin -- --purge-data
```

---

## Safety Boundaries & FAQ

Everything runs locally in the presentation layer, backed by 7 automated test gates:
- Zero external npm runtime dependencies; never touches `app.asar`, never breaks signatures, never hooks `fetch` or `XHR`;
- Never reads, caches, or sends OAuth tokens, cookies, or credential stores;
- Local CDP is locked to `127.0.0.1` / `localhost` with a minimal allowlist (`Network.*`, `Fetch.*`, `Debugger.*`, and `DOM.*` are permanently blocked);
- Pure DOM API + Shadow DOM construction (zero `innerHTML` / `eval`);
- Lifecycle hooks finish in `< 10ms` and return `{}` immediately.

<details>
<summary><strong>I installed it, but I don't see the titlebar icon or themes yet?</strong></summary>

Make sure Antigravity is completely closed (including any background tray icon) and reopened from your patched shortcut (or with `--remote-debugging-port=0`). Re-running `npm run install:plugin` prints which shortcuts were patched.
</details>

<details>
<summary><strong>Can I enable this alongside other theme plugins?</strong></summary>

Running multiple visual-injection plugins (such as `obsidian-prism`) at the same time will cause conflicting styles. Keep only one enabled at a time in the Plugins Manager.
</details>

<details>
<summary><strong>Where are settings, custom CSS, and drafts stored?</strong></summary>

Everything stays locally in `~/.gemini/antigravity/plugin_data/antigravity-prism-lite/` (`0600` permissions) and is never uploaded.
</details>

---

## Feedback & Contributions

Found a bug, a selector break after an Antigravity update, or want to add a theme? Issues and PRs are welcome. Before opening a PR, run the test suite to make sure all 30 tests and 7 security gates pass:

```bash
npm test
```

---

## Notice & License

> **Independent Community Project Notice**
>
> `antigravity-prism-lite` is an independent third-party open-source project and is **not affiliated with or endorsed by Google LLC**. It never modifies `app.asar`, never accesses account credentials or cookies, never intercepts network traffic, and can be uninstalled cleanly at any time.

Licensed under the [MIT License](./LICENSE).
