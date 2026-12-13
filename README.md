# Trailcast

Trailcast is a browser extension that turns right-click mouse strokes into navigation, tab, scroll, zoom, and window commands. It runs a dependency-free script on webpages and loads its popup and settings pages on demand.

## Install from source

Trailcast requires Node.js and pnpm.

1. Clone the repository and enter the project directory.

	```sh
	git clone https://github.com/mtsgsr/trailcast.git
	cd trailcast
	```

2. Install the project dependencies.

	```sh
	pnpm install
	```

3. Build the extension bundles for Chromium and Firefox.

	```sh
	pnpm build
	pnpm build:firefox
	```

## Load the unpacked extension

Browser settings pages and extension stores block all extension scripts. Test gestures on regular web pages.

### Chromium browsers

1. Open the extensions management page (`chrome://extensions` or `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select `.output/chrome-mv3`.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on**.
3. Select `.output/firefox-mv2/manifest.json`.

## Run checks and build packages

Run the commands below to check types, run the 184 unit and component tests, and create release archives.

```sh
pnpm typecheck
pnpm test
pnpm zip
pnpm zip:firefox
```

## Architecture

- `entrypoints/content.ts` mounts the gesture controller in web tabs and frames at `document_start`, handles reduced-motion-aware page scroll, page/Markdown URL copy, and smart video/player fullscreen toggling (`src/content/fullscreen.ts`), and answers background readiness pings.
- `src/content/overlay.ts` allocates a HiDPI canvas inside a closed shadow root with cached constructable stylesheets (`adoptedStyleSheets`) during a stroke, promotes the overlay into the browser Top Layer over fullscreen videos, frees GPU memory on release, and renders animated mini-trail HUD pills and pause notices.
- `src/content/gesture-controller.ts` tracks pointer and mouse strokes for right-click or middle-click triggers, repeated rocker clicks, optional idle cancellation, bypass modifiers, and link overrides, composed with `src/content/button-suppression.ts` and `src/content/wheel-gesture.ts`.
- `entrypoints/background.ts` handles tab, session, URL root/parent navigation, zoom, and window commands (including MRU last-active-tab switching, end-of-strip new tabs, and restored window fullscreen states), protects pinned tabs from `closeTab`, enforces window-scoped wheel switch pacing, syncs toolbar status badges, binds the `Alt+Shift+P` site pause shortcut, and injects restored or waking tabs.
- `src/core/` holds the pure gesture recognizer, SVG trail geometry, domain/path matching, badge state, MRU tab history (`tab-history`), window fullscreen restoration (`window-fullscreen`), window-scoped wheel switch throttle, and tab injection logic.
- `public/_locales/` holds English (`en`) and Brazilian Portuguese (`pt_BR`) WebExtension locale messages, loaded through `src/shared/i18n.ts` without duplicating locale JSON inside production JavaScript bundles.
- `entrypoints/popup/` and `entrypoints/options/` contain the React and Tailwind CSS interfaces, including the prioritized shortcut preview, expandable filterable list, and shared form controls (`src/components/FormControls/`).

## Documentation

Read [the privacy policy](PRIVACY.md) for storage and permission details. Read [the store listing guide](docs/store-listing.md) for store submission text and asset requirements.

## License

Released under the [MIT License](LICENSE).
