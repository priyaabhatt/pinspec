# pinspec for Raycast

Pin a UI change in **any Mac app** (Figma, the iOS Simulator, a native app, a browser) and copy it as one before/after image your coding agent can act on. It's the screenshot half of [pinspec](../README.md): drag to capture, add an After and a comment, copy.

The Chrome extension also reads a web page's CSS and snaps values to its design tokens. Raycast can't see inside pages, so this version has no CSS rows.

## Commands

| Command | What it does |
| --- | --- |
| **Pin a UI Change** | Opens the pin: Before, After and comment, with every action below. |
| **Capture Before** | Drag over any app to capture the Before, then opens the pin. Give it a hotkey in Raycast for one-step pinning. |

In the pin:

| Action | Shortcut |
| --- | --- |
| Capture Before / Copy Handoff Image | ↵ |
| Capture After | ⌘⇧A |
| Write or edit the comment (optional) | ⌘E |
| Paste an image from the clipboard (fills Before if empty, else After) | ⌘⇧V |
| Capture a new Before | ⌘⇧B |
| Start over | ⌃X |

Copy needs a Before and an After or a comment. The image is the same as the Chrome extension's: Before and After in one white frame, tagged and at the same scale (side by side, or stacked when both are wide), with your comment below.

## Install

Needs macOS, [Raycast](https://www.raycast.com) and [Node.js](https://nodejs.org) 22 or newer.

```sh
git clone https://github.com/priyaabhatt/pinspec.git
cd pinspec/raycast
npm install
npm run dev
```

`npm run dev` adds pinspec to Raycast and keeps it there after you stop it with Ctrl+C. To update later, `git pull` and run `npm run dev` again. If Raycast keeps an old icon, quit it, run `rm -rf ~/.config/raycast/extensions/pinspec`, run `npm run dev` again and reopen Raycast.

The first capture asks you to give Raycast **Screen Recording** permission (System Settings → Privacy & Security → Screen Recording). Turn it on, then **quit and reopen Raycast**: macOS only applies the permission after a relaunch. A capture that shows only your desktop wallpaper means the permission isn't active yet.

## Development

```sh
npm run typecheck
npm run lint
npm run build
```

`src/layout.ts` re-exports the frame layout the Chrome extension uses (`src/lib/frameLayout.ts`, tested there), so both lay out Before and After the same way. `src/macos.ts` captures with `screencapture`, reads the clipboard and draws the image with Cocoa through `osascript` (JavaScript for Automation), so it only runs on macOS.
