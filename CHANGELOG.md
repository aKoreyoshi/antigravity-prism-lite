# Changelog

All notable changes to `antigravity-prism-lite` are documented in this file.

## [2.2.2] - 2026-12-30

### Fixed
- **Composer `/` Slash Command & `@` Mention Popups**:
  - Removed `overflow: hidden` clipping and redundant outer `backdrop-filter` on `.surface-composer` in both Plugin Theme mode (`src/theme-engine/host-adapter.css`) and Custom Wallpaper mode (`src/ui/wallpaper/runtime.js`), restoring native `/` slash-command and `@` mention autocomplete popups while preserving the dual-state prismatic composer border.

## [2.2.1] - 2026-12-30

### Fixed
- **Built-in Browser Pane Occlusion (Electron Browser Hole Cutout)**:
  - Added real-time `clip-path: polygon(evenodd, ...)` cutout (`syncBrowserHoleCutout`) in `src/ui/wallpaper/runtime.js` tracking `[data-browser-hole]:not([data-browser-hole="false"])` and `body[data-has-browser-hole="true"]` via `MutationObserver` & `ResizeObserver`, so Antigravity's built-in browser pane renders cleanly while the left chat pane keeps the custom wallpaper.
  - Updated `src/theme-engine/host-adapter.css` to keep `html`, `body`, and `[data-browser-hole]` transparent whenever a native browser hole is open, preventing plugin themes from blocking embedded webpages.

## [2.2.0] - 2026-12-30

### Added
- **Independent Custom Wallpaper Studio (Mutual-Exclusion Mode)**:
  - Enabling a custom wallpaper automatically pauses plugin themes and unlocks native **Light / Dark** switching inside Prism Dock, while saving `lastPluginThemeId` so disabling or clearing the wallpaper seamlessly restores your previously active plugin theme.
  - Added **bidirectional nonlinear fade + top-arc titlebar veil** (`Bottom Fade` mode): center-to-center artwork alignment (`calc(100% + sidebarWidth)`), 80% frosted left sidebar with feathering, inverted elliptical top-arc vignette protecting titlebar controls, and a 5-stop nonlinear bottom fade into the native canvas.
  - Preserved dual-state prismatic composer borders inside wallpaper mode and ensured 0ms clean reveal across Automation / Plugins / right auxiliary panes without affecting settings modals.
- **Bidirectional Native Polarity Sync**:
  - Subscribed directly to Antigravity's native `themeModeProvider.onDidChange` (with 900ms anti-loop guard): switching native Light/Dark automatically maps to **Daylight Crystal** (`daylight-crystal`) or **Obsidian Night** (`obsidian-night`) when in plugin theme mode.
- **8-Tier Dynamic Book Equivalents**:
  - Added `BOOK_EQUIVALENT_TIERS` and `computeBookEquivalent()` scaling across 8 literary tiers (*The Little Prince* → *Walden* → *Three-Body Trilogy* → *Zizhi Tongjian* → *Twenty-Four Histories* → *Yongle Encyclopedia* → *Siku Quanshu* → *Full Wikipedia*).
- **Levitating Crystal Prism Logo**:
  - Redesigned `assets/logo.svg` and matching titlebar/Dock vector emblem.
- **Bilingual Documentation**:
  - Published Simplified Chinese default ([README.md](./README.md)) and English ([README.en.md](./README.en.md)) documentation with desktop previews covering all 4 themes, live theme switching, dark/light custom wallpaper fade, bottom micro-capsule popover, and Prism Dock panels.

### Fixed
- **5h Full-Quota Idle Timer Alignment**: Normalized `remainingFraction >= 0.9999` buckets to `resetTime: null, timerState: 'idle'` so untouched 100% 5-hour windows display `Idle` / `未计时` instead of placeholder rolling countdowns.
- **Exact 512K Context Token Alignment**: Updated `transcript-reader.mjs` (`parserVersion: 2`) to sum `input_tokens + cache_read_tokens + output_tokens` and added `sessionsById` mapping for accurate per-conversation context matching when switching history.
- **Plugin Installer Safety**: `scripts/install-plugin.mjs` now reads the package version dynamically and skips any local-only `assets/img/` folder.

## [2.1.1] - 2026-12-27

### Added
- Official Antigravity theme polarity synchronization (`themeModeProvider.pushUpdate`) and polarity `MutationObserver` guard.
- Complete 6-trigger low-frequency quota refresh cadence (startup, turn completion, reset-timer calibration, window focus, Dock open, 2-minute active fallback).
- True-alpha bidirectional `mask-image` conversation viewport feathering eliminating bottom gradient seams.

### Fixed
- Fixed Chinese segmented-button vertical wrapping inside Dock Appearance controls.
- Overrode inline `--onyx-*` variables on `<html>` for crisp cross-polarity switch/toggle contrast.

## [2.1.0] - 2026-12-27

### Added
- **Cross-Restart Composer Draft Memory** (`ComposerDraftStore`) with per-conversation isolation and Lexical paste-pipeline restoration.
- `QuotaForceRefreshGuard` tiered 60-second cooldown and rotating SVG refresh trigger.
- Click-origin radial `View Transition` theme switching in single-column Prism Dock.

### Fixed
- Resolved Protobuf `BigInt` CDP serialization error (`-32000`) in `renderer-proxy` quota fetching via safe in-renderer JSON serialization.
- Made left sidebar transparent under active wallpaper mode and updated default veil/blur to `0% / 0px`.

## [2.0.0] - 2026-12-25

### Added
- Clean-room v2 architecture: pure standard Sidecar plugin + right-hand Shadow DOM **Prism Dock** (`Alt+Shift+P`), declarative `0 B` on-demand channels, 3-tier resilient host selectors, unified DOM Bus, dual-engine personal quota (`renderer-proxy` + official `agy` CLI), and seamless lossless Windows `.lnk` shortcut patching with `RelaunchGuard`.
