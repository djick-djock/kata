# 01: Player adapts to landscape

Status: needs-triage
Scope: common

**What to build:** When the phone or tablet is turned sideways, the player layout changes so everything needed is visible without scrolling. Today the portrait layout is simply stretched: in landscape the timer ring is cut off at the bottom and Next, pause, previous and skip are off screen.

**Observed (screenshot, Galaxy phone, landscape):** header, two progress bars, image panel and exercise name fill the height; the ring shows only its top half; the controls and the Next line are unreachable.

**Proposed layout (to prototype):** two columns. Left: image panel, phase label, exercise name, Next line. Right: ring with the time, controls underneath (or beside the ring on wide tablets). Progress bars and "x left" stay on top across both columns, kept slim. Switch on aspect ratio (width > height), not on device type, so a tablet on its side and a phone sideways both work.

- [ ] In landscape every player control and the Next line are visible without scrolling, on a phone-sized screen (about 360 px tall)
- [ ] Rotating during a session keeps the timer, pause state and position; nothing restarts
- [ ] Portrait layout is unchanged
- [ ] Checked headless at phone landscape and tablet landscape, light and dark
- [ ] Other screens checked for the same clipping (completion screen, routine view); list any found as new tickets

**Blocked by:** None (prototype of the layout first)

## Comments
