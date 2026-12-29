<div align="center">

<img src="assets/logo.svg" width="96" height="96" alt="antigravity-prism-lite logo" />

# antigravity-prism-lite

**Lightweight, modular, 100% reversible optical UI theme suite & read-only quota monitor for Google Antigravity 2.0 Desktop**

**English (Current)** · [简体中文](./README.zh-CN.md)

Curated Dark & Light themes · Radial `View Transition` switching · Bidirectional native polarity sync · Independent Custom Wallpaper Studio · `0/1` cursor ripple & prismatic composer borders · Dual-engine personal quota monitor · `0 B` when disabled

[Themes](#-01--curated-optical-themes--radial-switching) · [Wallpaper Studio](#-02--independent-custom-wallpaper-studio) · [Interactions](#-03--micro-interactions--conversation-polish) · [Prism Dock & Quota](#-04--right-hand-prism-dock--dual-engine-quota) · [Security](#-05--security-privacy--compliance) · [Quick Start](#-06--quick-install--usage) · [Changelog](./CHANGELOG.md)

<p>
  <a href="https://github.com/aKoreyoshi/antigravity-prism-lite/releases"><img src="https://img.shields.io/badge/Release-v2.2.0-3b82f6?style=flat-square" alt="Release v2.2.0" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.0-16a34a?style=flat-square" alt="Node.js >= 22" />
  <img src="https://img.shields.io/badge/Runtime%20Deps-0-0f172a?style=flat-square" alt="Zero Runtime Dependencies" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-1e293b?style=flat-square" alt="Platform" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-7c3aed?style=flat-square" alt="MIT License" /></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.webp" />
  <source media="(prefers-color-scheme: light)" srcset="docs/media/hero-light.webp" />
  <img src="docs/media/hero-dark.webp" width="100%" alt="antigravity-prism-lite v2.2.0 hero showcase" />
</picture>

<sub>Previews are rendered from this repository's real theme tokens and UI architecture on an offline optical stage. All workspaces, conversations, and quota metrics shown are fictional.</sub>

</div>

> **Independent Community Project Notice**
>
> `antigravity-prism-lite` is an independent open-source project under the **MIT License** and is **not affiliated with or endorsed by Google LLC**. It never modifies `app.asar`, never touches OAuth tokens or cookies, never hooks `fetch`/`XHR`, and runs with **zero external npm runtime dependencies**.

---

## ✨ 01 · Curated Optical Themes & Radial Switching

Break free from the default binary Light/Dark toggle with **4 carefully calibrated flagship themes** (2 Dark + 2 Light, plus 5 extensible palettes in `src/themes/`) designed for long-session readability and crisp surface hierarchy.

<p align="center">
  <img src="docs/media/themes-gallery.webp" width="100%" alt="Four curated optical themes: Obsidian Night, Starlight Ceramic, Daylight Crystal, and Lilac Mint" />
</p>

- **Click-origin radial `View Transition`**: Switching themes from Prism Dock triggers a smooth circular ripple expanding from your exact click coordinates (with automatic CSS fallback).
- **Bidirectional native polarity sync**: Picking a Light or Dark plugin theme automatically syncs Antigravity's native Light/Dark mode — and switching Antigravity's own native Appearance setting automatically maps Light → **Daylight Crystal** and Dark → **Obsidian Night**.
- **1-click lossless restore**: Return to stock Antigravity appearance at any time without restarting.

<p align="center">
  <img src="docs/media/themes-switch.webp" width="100%" alt="Animated preview of radial View Transition theme switching inside Prism Dock" />
</p>

| Featured Theme | Theme ID | Polarity & Finish | Palette Preview | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **Obsidian Night** (黑曜深蓝) | `obsidian-night` | Dark · Glass | `#0B0F19` · `#151D30` · `#60A5FA` | Deep cool slate with icy prism highlights for night coding |
| **Starlight Ceramic** (星釉深夜) | `ceramic-deep-night` | Dark · Matte | `#10121B` · `#1A1E2E` · `#9B8AFB` | Low-glare ceramic indigo with soft lavender accents |
| **Daylight Crystal** (晴空水晶) | `daylight-crystal` | Light · Glass | `#F3F6FB` · `#FFFFFF` · `#3B6EF5` | Airy cool porcelain canvas with crisp azure accents |
| **Lilac Mint** (丁香薄荷) | `ceramic-lilac-mint` | Light · Matte | `#F4F2F8` · `#FCFBFE` · `#7C5CE6` | Calm lavender-tinted matte surface with mint & violet highlights |

---

## 🖼️ 02 · Independent Custom Wallpaper Studio

Turn your Antigravity desktop into a calm, legible visual sanctuary without sacrificing text contrast or breaking modal dialogs.

<p align="center">
  <img src="docs/media/wallpaper-studio.webp" width="100%" alt="Split showcase of Independent Custom Wallpaper Studio in Native Dark and Native Light modes" />
</p>

- **Mutual-exclusion mode with automatic theme memory**: Enabling a wallpaper cleanly pauses plugin themes while unlocking full freedom to toggle **Native Light / Native Dark** directly inside Prism Dock; disabling or clearing the wallpaper automatically restores your previous plugin theme.
- **Optical bidirectional nonlinear fade**:
  - **Center-to-center composition**: Full-window wallpaper spans `calc(100% + sidebarWidth)` so artwork centers naturally over the conversation canvas.
  - **Top-arc vignette + 5-stop bottom fade**: An inverted elliptical top veil keeps titlebar icons crisp while leaving the central artwork unobstructed, and a 5-stop nonlinear gradient melts smoothly into the native canvas behind the composer.
  - **80% frosted left sidebar**: Keeps conversation titles legible while gently letting artwork bleed across the left edge.
- **Flexible presentation & local safety**: Supports `JPG / PNG / WebP / GIF / AVIF` served over loopback with magic-byte verification and sensitive-directory blocking (`Full Window / Home Only / Right Pane`, `Top / Center / Bottom` anchor, `Bottom Fade / Uniform Veil`, blur & coverage sliders, plus sanitized local Custom CSS). *(Dynamic video wallpaper is reserved for a future milestone.)*

---

## ⚡ 03 · Micro-Interactions & Conversation Polish

Every visual enhancement is engineered to stay **zero-CPU at idle** and completely out of your way once you start reading or coding.

<p align="center">
  <img src="docs/media/interactive-effects.webp" width="100%" alt="Animated preview of 0/1 binary ripple matrix, cursor-tracked hover prism border, and 360-degree rotating streaming border" />
</p>

- **Empty-state `0 / 1` binary ripple matrix**: Appears exclusively on blank new-chat screens with an exact canvas `evenodd` cutout around the Welcome Dashboard and Composer; stops animating automatically when the cursor rests (`0%` idle CPU).
- **Dual-state prismatic composer border**:
  - **Hover spotlight**: Moving your cursor across the composer illuminates a crisp 2px horizontal-tracked prism border around `--prism-cx`.
  - **Streaming aurora**: While Antigravity is generating a reply, the entire composer illuminates with a smooth `360°` rotating iridescent ring and extinguishes automatically upon completion.
- **Empty-state Home Welcome Dashboard**: Centered telemetry card on new conversations (`Overview / Models / Model Quota` × `All / 30d / 7d`) with 6 local KPI cards, a theme-synced 26-week heatmap, and an **8-tier dynamic book-equivalent meter** (scaling up from *The Little Prince* through *Three-Body*, *Yongle Encyclopedia*, *Siku Quanshu*, to *Full Wikipedia*).
- **Borderless conversation flow & productivity polish**:
  - **True-alpha `mask-image` fade**: Eliminates harsh color seams between conversation scroll content and the composer.
  - **Cross-restart composer draft memory**: Automatically persists unsent input per conversation in local `0600` storage (`ComposerDraftStore`), restoring seamlessly into Lexical after restart and clearing on send.
  - **Quiet code & diff ergonomics**: Emerald left-rail soft diffs, sticky collapse headers for code blocks over 14 lines, stream focus guard, and lossless drag-reordering for sidebar sessions.

---

## 🎛️ 04 · Right-Hand Prism Dock & Dual-Engine Quota

Click the **levitating prism icon** in the titlebar or press **`Alt + Shift + P`** to open the Shadow DOM-isolated **Prism Dock** (supports both floating overlay and pinned layouts).

<p align="center">
  <img src="docs/media/prism-dock-showcase.webp" width="100%" alt="Triple-panel showcase of Prism Dock v2: Themes & Appearance, Independent Wallpaper Studio, and Dual-Engine Quota & 0 B Channels" />
</p>

### Dual-Engine Personal Quota Monitor (Read-Only · 60s Guard)

| Engine | How It Works | Latency | Requirements |
| :--- | :--- | :--- | :--- |
| **`Renderer-Proxy` (Default)** | Read-only host-session status query inside your active Antigravity renderer (zero token sniffing, zero external requests) | Milliseconds | Built-in — no CLI install needed |
| **Official `agy` CLI** | Invokes unmodified official `agy usage --json` asynchronously | ~9s cold start (`0 MB` idle) | Optional official `agy` CLI (`v1.5.22+`) |

- **Inline Prism Micro-Capsule**: Embedded cleanly inside the composer footer bar (`✦ [ring] 8% 42.8K · Quota 84% · ↻ 42m`) with exact `input + cache_read + output` 512K context tracking, 1-second local reset countdowns, `100% · Idle` handling for untouched full 5h buckets, and an upward hover/click detail popover.
- **6 low-frequency refresh triggers + strict 60s cooldown**: Refreshes on startup, turn completion (`Stop` hook), countdown expiration calibration, window focus, Dock open, and 2-minute active fallback — guarded by `QuotaForceRefreshGuard` to prevent rapid polling.
- **Declarative `0 B` on-demand channels**: Every module (capsule, drafts, clean flow, sticky code fold, focus guard, sidebar sort, home dashboard, cursor matrix) can be toggled independently with explicit teardown (`0 B` injected when off). A clean **Mascot** placeholder tab is reserved for future community extensions.

---

## 🛡️ 05 · Security, Privacy & Compliance

All 7 automated security & architecture gates run on every `npm test`:

| Gate | Guarantee |
| :--- | :--- |
| **Zero Runtime Dependencies** | Built exclusively on Node.js 22+ native APIs (`node:*`, native `WebSocket`). Zero third-party npm supply-chain risk. |
| **Zero `innerHTML` / `eval`** | Strictly DOM-node construction inside Shadow DOM, fully compliant with Trusted Types and CSP. |
| **Zero Credential Access** | Never reads, caches, or transmits OAuth tokens, cookies, or credential stores; zero remote API calls. |
| **Minimal Loopback-Only CDP** | Binds strictly to `127.0.0.1` / `localhost` with an explicit method allowlist — `Network.*`, `Fetch.*`, `Debugger.*`, and `DOM.*` are permanently blocked. |
| **Zero `app.asar` Tampering** | Never patches official binaries, never breaks code signatures, never hooks `fetch` or `XHR`. |
| **Fast Non-Blocking Hooks** | `hooks/signal.mjs` writes lightweight turn signals in `< 10ms` and immediately returns `{}`. |
| **100% Reversible Uninstall** | Disabling or uninstalling cleanly removes all injected styles and restores any patched Windows shortcuts. |

---

## 🚀 06 · Quick Install & Usage

### Prerequisites
- **Google Antigravity 2.0 Desktop** (deeply verified on Windows with seamless shortcut patching; supported on macOS & Linux)
- **Node.js `>= 22.0.0`** (no `npm install` required)

### 1. Clone, Verify & Install

```bash
git clone https://github.com/aKoreyoshi/antigravity-prism-lite.git
cd antigravity-prism-lite

# Run all 30 unit tests and 7 security gates
npm test

# Install to ~/.gemini/config/plugins/antigravity-prism-lite
npm run install:plugin
```

### 2. Restart Antigravity to Activate

- **Windows (Seamless Launch)**:
  - `npm run install:plugin` automatically discovers your native `Antigravity.exe` shortcuts (Desktop including redirected/OneDrive Desktop, Start Menu, Taskbar), appends `--remote-debugging-port=0` losslessly, and records a ledger for exact rollback on uninstall.
  - **Fully quit Antigravity** and launch it normally from your existing Desktop / Start Menu icon.
  - If an official Antigravity update overwrites your shortcut, the sidecar's `RelaunchGuard` automatically re-patches it and offers a 1-click smooth relaunch.
- **macOS / Linux**:
  ```bash
  # macOS example
  open -a "Antigravity" --args --remote-debugging-port=0
  ```

### 3. Optional: Install Official `agy` CLI (for Engine B)

The default `Renderer-Proxy` engine works out of the box with no extra tools. If you prefer switching to the official `agy usage --json` engine:

```powershell
# Windows PowerShell
irm https://antigravity.google/cli/install.ps1 | iex
```

### 4. Uninstall & Lossless Rollback

```bash
# Uninstall plugin and automatically restore all patched Windows shortcuts
npm run uninstall:plugin

# Optional: also remove local settings, custom CSS, and composer drafts
npm run uninstall:plugin -- --purge-data
```

---

## ❓ 07 · FAQ & Contributing

<details>
<summary><strong>I installed the plugin, why don't I see the Prism icon or themes yet?</strong></summary>

Make sure Antigravity is **completely closed** (including any background tray process) and relaunched from your patched Desktop / Start Menu shortcut (or with `--remote-debugging-port=0`). Re-running `npm run install:plugin` will show the exact shortcuts patched.
</details>

<details>
<summary><strong>Can I run this alongside other Antigravity skinning plugins?</strong></summary>

Running multiple visual-injection plugins simultaneously (e.g., `obsidian-prism` or other theme injectors) can cause conflicting styles. Please keep only **one** theme plugin enabled at a time in Antigravity's Plugins Manager.
</details>

<details>
<summary><strong>Where are my preferences, custom CSS, and saved drafts stored?</strong></summary>

All local state stays strictly on your machine under `~/.gemini/antigravity/plugin_data/antigravity-prism-lite/` (`0600` permissions) and is never uploaded anywhere.
</details>

### Feedback & Contributions

Encountered a bug, host UI change, or have a great theme idea? Feel free to open an **Issue** or submit a **Pull Request**! Before opening a PR, please verify all 30 tests and 7 security gates pass:

```bash
npm test
```

All contributions must uphold the core boundaries: zero runtime dependencies, zero `innerHTML` / `eval`, zero credential access, and zero `app.asar` modification.

---

## 📄 License

Released under the [MIT License](./LICENSE).
