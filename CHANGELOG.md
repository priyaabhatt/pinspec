# Changelog

## Unreleased

### Changed

- Before and After stack, Before above After, whenever both are big wide sections (wider than tall and too wide for half the image each). Small changes and tall pictures stay side by side.

## 0.2.0 (2026-11-18)

### New

- **Raycast extension** for macOS: pin a change in any app (Figma, the Simulator, native apps) and copy the same before/after handoff image. See `raycast/README.md`.
- **Drag a box to pin any part of the page.** Click still picks an element; press and drag draws a box, and Before is exactly that box. Works on canvas-drawn boards such as Figma's, where a frame isn't an element of its own.
- **Clear or replace either image.** Hover the Before or After and click ✕. An empty slot takes a pasted image (⌘V fills Before first, then After) or **Select on page**, which sets the card aside while you click or drag on the page.
- **The comment is optional.** Copy works once there's a comment, an After or a CSS change.
- **CSS changes read as instructions** in the copied image: "Change the width from 232px to w-88 (352px), the nearest step to 350px."

### Changed

- Buttons press in slightly, the { } picker grows from its trigger, toasts stay 4 seconds and fade out, and tooltips wait half a second; all of it is off with reduced motion, and nothing you trigger from the keyboard animates.
- When Before and After are both wide, the copied image stacks them, Before above After, instead of shrinking them side by side.
- New icon: a black yin-yang brushstroke on lime.
- The copied image shows Before and After in one white frame with small before/after tags, both at the same scale, instead of grey panels.
- With no After and no CSS change, the copied image shows just the element, untagged.
- The copied image no longer has captions under the pictures, an empty Comment section, or the agent footer.
- Before and After are cropped to exactly the selected element, with nothing around it.
- Copied images stay sharp: the image grows wider when the pictures need it, instead of shrinking a wide After to half size.
- The card and picker are always light, matching the copied image. The toolbar is dark, and both float on a clear shadow.
- In the card, the arrow sits centred between the before value and the after box, and the card's ✕ button is gone. Esc still discards the pin.

### Fixed

- Focus rings show again on every button and input (a build step had been resetting them), and everything works from the keyboard: ↵ picks the highlighted element, the arrows move through the { } picker, and focus returns to the toolbar when a card closes.
- The toolbar drags with the main button only, can't get stuck to the pointer, and stays on screen when the window shrinks.
- In narrow windows the card fits the window; above an element near the bottom it stays clear of the toolbar.
- A URL at the start of a comment wraps in the copied image and keeps its case; custom properties read as `Set --x to …`; a colour with an undefined variable and a token more than 15% away are left raw instead of snapped; an element wider than the window says it was cropped.
- Nothing in the card jumps any more:
  - the card keeps the side it opened on and scrolls inside instead of flipping above the element as you type;
  - ticks in the { } picker are applied when it closes, so its list doesn't move under the pointer;
  - a CSS row's hint line is always reserved, so typing a value doesn't push the rows below;
  - Copy keeps its width while it says "Copying…";
  - pasting an After no longer nudges the Before.
- Dictated or pasted text and images reach the card on pages that intercept paste.
- Shadows, focus rings, dashed borders and border colours render inside pinspec; a build step had been resetting them.
- A copy that finishes after you've moved on no longer wipes the next pin.
- Double-clicks, Backspace after ✕, the toolbar during Select on page, and a page scrolling during capture all behave.

## 0.1.0 (2026-10-19)

First release.

- Floating, draggable toolbar; activating pinspec starts selecting right away.
- Element selection with hover tint and size label; ↑ and ↓ move between parent and child.
- Annotation card with Before and After images, a required comment, and ⌘V paste routing.
- CSS rows picked with checkboxes, applied live on the page, and snapped to the page's Tailwind and shadcn tokens, with a per-row exact option.
- Copy composes one PNG (Before, After, CSS, comment, agent footer) to the clipboard.
- Agent footer that says how to find the element, where the target comes from, and to change only this usage of a shared component (#4).
- Snapping works on non-Tailwind sites with names like `--space-4`, `--rounded-md` or `--brand-primary`, shown as `var(--space-4)` (#8).
- End-to-end tests in a real browser, run in CI on every pull request (#9).
- Chrome Web Store listing, graphics, privacy policy, and versioned release zips from `v*` tags (#10).
- Icons select as one `<svg>`, invisible overlays are skipped, ↓ steps into the child under the pointer, and the hover label shows a breadcrumb (#7).
- Logo: a pointer over a selection box.
- ⌥⇧P (Alt+Shift+P) turns pinspec on and off (#3).
- The toolbar, card and property picker follow the system's dark mode (#6).
- Elements taller than the screen are captured in full by scrolling and stitching, including inside scroll containers. Sticky headers are hidden while capturing (#5).
