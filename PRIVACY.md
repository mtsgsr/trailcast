# Trailcast privacy policy

Trailcast processes all mouse input locally inside your browser. This document describes what data Trailcast stores and why it requests each browser permission.

## Data collection

Trailcast does not collect personal information, browsing history, page contents, keystrokes, or analytics.

## Local and synced storage

Trailcast stores one configuration object named `trailcastSettings` using `storage.sync`, with `storage.local` as a fallback when sync is unavailable. That object holds only your gesture bindings, trail appearance, sensitivity thresholds, trigger button, bypass modifier, rocker gestures, wheel speed and direction, pinned-tab protection, idle cancellation, and your list of excluded domains. Trailcast also uses ephemeral `storage.session` (cleared when the browser closes) solely to remember whether a window was maximized before entering fullscreen.

## Network activity

Trailcast makes zero outbound network requests. No telemetry, crash reports, or settings leave your browser profile unless you turn on browser profile sync yourself.

## Permissions

| Permission | Purpose |
|---|---|
| `storage` | Save and sync your `trailcastSettings` configuration across tabs and browser restarts. |
| `tabs` | Read the active tab URL in the popup, switch tabs, zoom pages, duplicate tabs, and open new tabs. |
| `sessions` | Restore recently closed tabs when you run the Reopen Closed Tab gesture. |
| `scripting` | Inject `content-scripts/content.js` into open web tabs on install, update, browser startup, or tab wake in Chromium browsers. |
| `<all_urls>` | Run mouse gesture tracking on `http` and `https` pages that you have not excluded. |

## Contact

Report privacy questions or issues in the [Trailcast repository](https://github.com/mtsgsr/trailcast).
