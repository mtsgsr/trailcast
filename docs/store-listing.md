# Trailcast store listing reference

Use the text and checklist below when submitting Trailcast to browser extension stores.

## Short summary

Fast, customizable mouse gestures for tabs, navigation, scrolling, links, and windows.

## Store description

Trailcast lets you control your browser with quick right-click mouse strokes, rocker clicks, and scroll wheel gestures.

Default bindings include:

- Left: Back
- Right: Forward
- Up: Scroll to Top
- Down: Scroll to Bottom
- Down then Right: Close Tab
- Left then Up: Reopen Closed Tab
- Right then Up: New Tab, or Open Link in Background Tab when started on a link
- Right then Down: Reload Page
- Right, Down, then Left: Hard Reload (Bypass Cache)
- Down then Up: Duplicate Tab, or Open Link in Foreground Tab when started on a link
- Down, Up, then Left: Pin or Unpin Tab
- Up then Left: Previous Tab
- Up then Right: Next Tab
- Up, Right, then Down: Toggle Fullscreen (video player when started over a video, or browser window otherwise)
- Down then Left: Close Window
- Left then Right: Switch to Last Active Tab
- Right, Up, then Left: New Private Window
- Right, Up, then Down: Move Tab to New Window
- Right then Left: Mute or Unmute Tab
- Up then Down: Copy Page URL, or Copy Link URL when started on a link
- Up, Down, then Up: Copy Markdown Link
- Left then Down: Go to Site Home
- Left, Down, then Up: Go Up One URL Level

Customize every action in Settings with a visual recorder, live test pad, adjustable trail color, width, and opacity, and a per-site exclusion list for web apps that need native right-click dragging.

Trailcast runs zero analytics and makes zero network requests.

## Permission justifications

- **Single purpose.** Execute user-configured browser commands from right-click mouse gestures, rocker clicks, and right-click scroll wheel actions.
- **`storage`.** Persist gesture bindings, appearance preferences, sensitivity values, and excluded domain rules in `trailcastSettings`, plus ephemeral `storage.session` window fullscreen state (cleared on browser close).
- **`tabs`.** Run tab navigation, tab creation, tab switching, zoom, pin, mute, and popup hostname detection.
- **`sessions`.** Restore the most recently closed tab for the Reopen Closed Tab action.
- **`scripting` (Chromium builds).** Inject `/content-scripts/content.js` into open `http` and `https` tabs on install, update, browser startup, or tab wake so existing and restored tabs work without a manual reload.
- **`<all_urls>`.** Attach the right-click gesture listener on webpages where the user draws strokes.

## Visual asset checklist

- 1280x800 screenshot showing an active gesture trail and center HUD on a webpage.
- 1280x800 screenshot showing the Settings gestures table and recorder dialog.
- 1280x800 screenshot showing the Appearance or Behavior settings tab with the live test pad.
- 1280x800 screenshot showing the toolbar popup with site pause controls.
- 440x280 small promotional tile.
- 128x128 store icon from `public/icon/128.png`.
