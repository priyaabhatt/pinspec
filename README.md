<div align="center">

<img src="build/icon.svg" width="72" height="72" alt="" />

# pinspec

**Pin a UI change on any page and copy it as one image your coding agent can act on.**

[![CI](https://github.com/priyaabhatt/pinspec/actions/workflows/ci.yml/badge.svg)](https://github.com/priyaabhatt/pinspec/actions/workflows/ci.yml)
[![Build extension](https://github.com/priyaabhatt/pinspec/actions/workflows/release.yml/badge.svg)](https://github.com/priyaabhatt/pinspec/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

</div>

A screenshot leaves the agent guessing which element you mean and what values you want. pinspec copies one image with the element, its current CSS, the target values snapped to your design system, and your comment.

<p align="center">
  <img src="docs/images/handoff.png" width="720" alt="A pinspec handoff image: Before and After screenshots of a button, changes written as sentences such as &quot;Change the width from 232px to w-88 (352px), the nearest step to 350px.&quot;, and the comment." />
</p>

## Install

### Chrome extension

**With a coding agent:** paste this into Claude Code, Codex or Cursor:

> Install the pinspec Chrome extension for me by following https://github.com/priyaabhatt/pinspec/blob/main/INSTALL.md

**By hand:**

1. Download the built extension:
   ```sh
   git clone -b extension https://github.com/priyaabhatt/pinspec.git ~/pinspec-extension
   ```
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `pinspec-extension` folder in your home folder.

To update, run `git -C ~/pinspec-extension pull` and click ↻ on pinspec's card. [INSTALL.md](INSTALL.md) covers other browsers and troubleshooting.

### Raycast extension (macOS, any app)

Pin a change in Figma, the iOS Simulator or any Mac app. Needs [Raycast](https://www.raycast.com) and [Node.js](https://nodejs.org) 22+.

```sh
git clone https://github.com/priyaabhatt/pinspec.git ~/pinspec
cd ~/pinspec/raycast && npm install && npm run dev
```

When it's ready, press Ctrl+C; pinspec stays in Raycast. On the first **Capture Before**, allow Raycast in System Settings → Privacy & Security → Screen Recording, then reopen Raycast.

To update, `git pull` and run `npm run dev` again. If the icon stays old, quit Raycast, run `rm -rf ~/.config/raycast/extensions/pinspec`, then `npm run dev`. Shortcuts are in [raycast/README.md](raycast/README.md).

## Usage

1. Press **⌥⇧P** (Alt+Shift+P on Windows and Linux) or click the pinspec icon.
2. Click the element to change. **↑**/**↓** move to the parent or child; drag a box to select part of a canvas.
3. Optional: write a comment, paste an After image with **⌘V** (or **Select on page**), or click **{ }** to change CSS values.
4. Press **⌘↵** to copy, then paste into your coding agent.

**Esc** discards the pin.

<p align="center">
  <img src="docs/images/card.png" width="720" alt="The pinspec annotation card attached to a selected button, showing the element's screenshot, the after-image slot, a comment and three CSS rows." />
</p>

Values snap to the page's Tailwind and shadcn tokens (`350px` → `w-88`) or its own CSS variables. Mark a row **exact** to keep your value.

## Privacy

pinspec asks only for `activeTab` and `scripting`, makes no network calls and stores nothing. See the [privacy policy](PRIVACY.md).

## Development

Requires Node 20+.

```sh
npm install
npm run build      # then Load unpacked the dist folder
npm run typecheck
npm test
npm run test:e2e
```

### Project structure

| Path | Purpose |
| --- | --- |
| `src/lib/` | Pure logic: the pin, CSS rows, design-system snapping, the frame layout (unit tested) |
| `src/content/` | The UI in a shadow root, screenshots and the composed PNG |
| `src/background/` | Injects pinspec and takes screenshots |
| `raycast/` | The Raycast extension |
| `e2e/` | End-to-end tests in Chromium |

To make your own version, see [BUILD-YOUR-OWN.md](BUILD-YOUR-OWN.md). Every merge to `main` publishes the `extension` branch ([store/](store/README.md)).

## Contributing

Open a pull request against `main` with the checks above passing. Terms are in [GLOSSARY.md](GLOSSARY.md), decisions in [docs/adr/](docs/adr/). Ideas and bugs go in [Issues](https://github.com/priyaabhatt/pinspec/issues).

## License

[MIT](LICENSE) © 2026 Priya Bhatt
