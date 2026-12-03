<div align="center">

<img src="build/icon.svg" width="72" height="72" alt="" />

# pinspec

**Pin a UI change on any page and copy it as one image your coding agent can act on.**

[![CI](https://github.com/priyaabhatt/pinspec/actions/workflows/ci.yml/badge.svg)](https://github.com/priyaabhatt/pinspec/actions/workflows/ci.yml)
[![Build extension](https://github.com/priyaabhatt/pinspec/actions/workflows/release.yml/badge.svg)](https://github.com/priyaabhatt/pinspec/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

</div>

When a designer hands a developer a screenshot, the coding agent has to guess which element is meant, what the target values are, and which design tokens to use. pinspec writes the handoff for the agent instead: the exact element, its current CSS, the target, the values snapped to the codebase's design system, and the designer's comment, all in one PNG on the clipboard.

<p align="center">
  <img src="docs/images/handoff.png" width="720" alt="A pinspec handoff image: Before and After screenshots of a button, changes written as sentences such as &quot;Change the width from 232px to w-88 (352px), the nearest step to 350px.&quot;, and the comment." />
</p>

## Install

### Chrome extension

**With a coding agent (easiest):** paste this into Claude Code, Codex or Cursor:

> Install the pinspec Chrome extension for me by following https://github.com/priyaabhatt/pinspec/blob/main/INSTALL.md

The agent downloads pinspec and opens Chrome's extensions page; you then click through three short steps it gives you.

**By hand:**

1. Download the built extension (needs [git](https://git-scm.com/downloads)):
   ```sh
   git clone -b extension https://github.com/priyaabhatt/pinspec.git ~/pinspec-extension
   ```
2. In Chrome, open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `pinspec-extension` folder in your home folder.
4. Pin pinspec from the puzzle-piece menu, open any website and press **⌥⇧P** (Alt+Shift+P on Windows and Linux).

To update, run `git -C ~/pinspec-extension pull` and click ↻ on pinspec's card in `chrome://extensions`. [INSTALL.md](INSTALL.md) has the details, other browsers and troubleshooting.

### Raycast extension (macOS, any app)

Pin a change in Figma, the iOS Simulator or any Mac app: drag to capture the Before, add an After and a comment, and copy the same handoff image. It has no CSS rows, since it can't read a web page. Needs [Raycast](https://www.raycast.com) and [Node.js](https://nodejs.org) 22 or newer.

1. Download pinspec's source and build the extension into Raycast:
   ```sh
   git clone https://github.com/priyaabhatt/pinspec.git ~/pinspec
   cd ~/pinspec/raycast
   npm install
   npm run dev
   ```
   When it says it's ready, press Ctrl+C. pinspec stays in Raycast.
2. Run **Capture Before** in Raycast. macOS asks for **Screen Recording** permission: turn on Raycast in System Settings → Privacy & Security → Screen Recording, then **quit and reopen Raycast**. A capture that shows only your wallpaper means the permission isn't active yet.
3. Optional: give **Capture Before** a hotkey in Raycast Settings → Extensions → pinspec.

Then drag over what you want to change. In the card: **⌘⇧A** captures the After, **⌘⇧V** pastes an image, **⌘E** adds a comment, **⌘⇧B** retakes the Before, **↵** copies the image, and **⌃X** starts over.

To update, run `cd ~/pinspec && git pull && cd raycast && npm install && npm run dev`. [raycast/README.md](raycast/README.md) has every shortcut.

If Raycast still shows an old icon or old behaviour after updating, clear its copy of the extension:

1. Quit Raycast (⌘Q from its menu bar icon).
2. Run:
   ```sh
   rm -rf ~/.config/raycast/extensions/pinspec
   cd ~/pinspec/raycast && npm run dev
   ```
3. When it's ready, press Ctrl+C and reopen Raycast.

If that isn't enough, open Raycast Settings → Extensions, right-click **pinspec** under Development, choose **Uninstall**, and run `npm run dev` again.

### Your own version

Fork the repository and build it yourself: [BUILD-YOUR-OWN.md](BUILD-YOUR-OWN.md) covers copying, building, renaming, sharing with your team and pulling in later updates.

## Usage

1. Click the pinspec icon or press **⌥⇧P** (**Alt+Shift+P** on Windows and Linux). The toolbar appears and selection starts. The same shortcut turns pinspec off; change it at `chrome://extensions/shortcuts`.
2. Hover and click the element to change. The label shows where you are (`div.card › button.btn`). **↑** selects the parent, **↓** steps back down or into the child under the pointer, **Esc** cancels selecting. To select part of something that isn't its own element, such as a frame in Figma or anything drawn on a canvas, drag a box instead.
3. Write or dictate what should change. The comment is optional when the After or a CSS change says it all.
4. Optional: press **⌘V** in the card to paste an After image, or click **Select on page** to take it from the page. Hover either image and click its ✕ to clear it; a paste or Select on page fills it again.
5. Optional: click **{ }**, tick properties, then type their after values.
6. Click **Copy** (or press **⌘↵**) and paste the image into Codex, Claude Code or Cursor.

Esc while the card is open discards the pin; the toolbar's ✕ turns pinspec off. Pressing the pointer button in the toolbar lets go of the element but keeps your comment, After and CSS rows (the draft) for the next element you pick. Dragging the toolbar moves it anywhere on the page.

### The copied image

| Section | Contents |
| --- | --- |
| Before | The selected element or dragged box, cropped exactly. Untagged and full width when there's no After |
| After | Your pasted or grabbed image, or the live preview of your CSS changes. Left out when you've pasted nothing and changed no CSS |
| Changes | Each CSS row as a sentence, e.g. "Change the width from 232px to w-88 (352px), the nearest step to 350px." |
| Comment | Your comment, as typed or dictated. Left out when empty |

## Features

- **Works on any page:** production, Vercel previews and localhost. It reads the rendered page; no source code or dev install needed.
- **Precise selection:** hover to highlight, ↑ and ↓ to move between parent and child, click to pick, or drag a box around any part of the page. Icons, elements under invisible overlays and frames drawn on a canvas are easy to reach.
- **Before and After:** the element is captured automatically; paste the target image with ⌘V.
- **CSS rows:** tick the properties you want to change and type the new values. They're applied live on the page.
- **Snapped to the design system:** reads Tailwind v4 and shadcn tokens from the page, so `350px` becomes `w-88` and `#6B7280` becomes `text-muted-foreground`. Sites with their own names (`--space-4`, `--brand-primary`) snap to `var(--space-4)`. Mark any row **exact** to keep your value.
- **Private by design:** no backend, no network calls, nothing stored. The pin is gone once copied.

<p align="center">
  <img src="docs/images/card.png" width="720" alt="The pinspec annotation card attached to a selected button, showing the element's screenshot, the after-image slot, a comment and three CSS rows." />
</p>

## Permissions and privacy

pinspec asks only for `activeTab` and `scripting`. It runs on a tab only after you click its icon, and it never sends data anywhere. Screenshots and the composed image stay in your browser until you paste them. See the [privacy policy](PRIVACY.md).

## Development

### Build from source

Requires Node 20 or newer.

```sh
git clone https://github.com/priyaabhatt/pinspec.git
cd pinspec
npm install
npm run build
```

Then load the `dist` folder with **Load unpacked**, as in [Install](#install).

To make and share your own version, see [BUILD-YOUR-OWN.md](BUILD-YOUR-OWN.md).

### Scripts

```sh
npm run dev        # rebuild the content script on save
npm run typecheck
npm test           # unit tests
npm run test:e2e   # builds, then drives the extension in Chromium on the dev pages
npm run build
```

After a rebuild, click ↻ on pinspec's card in `chrome://extensions` and reload the page. `dev/index.html` is a test page with a small Tailwind and shadcn token set, and `dev/custom-tokens.html` uses hand-rolled token names; serve them with `cd dev && python3 -m http.server`.

### Project structure

| Path | Purpose |
| --- | --- |
| `src/background/index.ts` | Injects or toggles pinspec on icon click; takes screenshots |
| `src/content/index.tsx` | Mounts the UI in a shadow root, isolated from the page |
| `src/content/App.tsx` | Renders the pin and holds UI-only state (the picker, the toast) |
| `src/content/Selector.tsx` | Element selection overlay |
| `src/content/Card.tsx` | Annotation card, paste handling and CSS rows |
| `src/content/CssPicker.tsx` | Property picker with checkboxes and the class list |
| `src/content/tokens.ts` | Reads design tokens from the page's CSS |
| `src/lib/pin.ts` | A pin's contents and lifecycle: pick, Remove, Copy, Discard (unit tested) |
| `src/content/pinEnvironment.ts` | The browser behind the pin: screenshots, clipboard, live preview |
| `src/lib/cssRow.ts` | One CSS row resolved for the live preview, the card and the handoff image |
| `src/lib/designSystem.ts` | The page's design system: snap and name values (unit tested) |
| `src/lib/snap.ts` | Snapping rules and token kinds, used by the design system |
| `e2e/pinspec.test.mjs` | End-to-end tests: pin flow, picker, selection, tall capture, custom tokens |
| `src/content/compose.ts` | Draws the final PNG |
| `build/postcss-shadow-safe.js` | Makes Tailwind's output work inside a shadow root |

Built with React, Tailwind CSS v4, shadcn/ui and Vite.

### Known limitations

- Tokens are read from same-origin stylesheets only; browsers block reading rules from other domains.
- Chrome doesn't allow extensions on `chrome://` pages or the Chrome Web Store.

## Releasing

Every merge to `main` builds the extension, publishes it to the `extension` branch, and, once set up, uploads it to the Chrome Web Store for review. Users get it through Chrome's automatic updates. Setup: [`store/AUTO-PUBLISH.md`](store/AUTO-PUBLISH.md). The listing text and graphics are in [`store/`](store/README.md).

## Contributing

`main` only changes through pull requests. Branch from `main`, make sure `npm run typecheck`, `npm test`, `npm run test:e2e` and `npm run build` pass, and open a PR using the template. Bug reports and ideas are welcome in [Issues](https://github.com/priyaabhatt/pinspec/issues).

The project's vocabulary is in [`GLOSSARY.md`](GLOSSARY.md) and its key decisions in [`docs/adr/`](docs/adr/). Coding agents get project skills for code review, PR writing, module design, architecture reviews, debugging, domain modelling and retrospectives from [`.claude/skills/`](.claude/skills/README.md).

## License

[MIT](LICENSE) © 2026 Priya Bhatt
