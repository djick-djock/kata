# 02: Exercise image and name easier to see in the player

Status: needs-triage
Scope: common

**What to build:** During a workout the image and name should tell you what the exercise is at a glance. The owner likes the current portrait layout, but the image panel is small: the drawing occupies a small part of a wide, short panel (about 15% of the screen height, drawing about a third of its width). Better drawings may come later; this ticket is about giving the current ones more room.

**Proposed options (to prototype and compare, owner chooses):**
- A. Taller panel: image panel grows to about 25–30% of the height; ring and controls shrink a little.
- B. Image replaces the ring's centre area less, but the ring becomes a thin bar under the image, freeing space for a large image.
- C. Tap the image to enlarge it full screen (timer keeps running, tap again to close). Layout unchanged otherwise.
- D. A + C together.

- [ ] Prototypes of the options on the real player, same data, portrait phone size
- [ ] Owner picks one; chosen layout built
- [ ] The drawing scales up to fill the panel without distortion, light and dark
- [ ] Long exercise names (e.g. "Figure-four glute stretch") still fit on two lines
- [ ] Timer, Next line and controls stay visible without scrolling at 360 x 640 px

**Blocked by:** 01 only if the same layout code is touched (do them together, landscape reuses the chosen image size)

## Comments
