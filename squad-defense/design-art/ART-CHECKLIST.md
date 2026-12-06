# Art self-check (run before showing any art; Doc 10:14Z: "make checking for half-assed modelling a regular thing")
1. Zoom in on every part. Does it have real, functional construction (mounts, hinges, springs, feeds, latches), or is it a decorative shape?
2. Is every part attached to something, with sensible proportions relative to the rest of the gun and to the ground / hand?
3. Does each state work: deployed, folded, loaded, empty, with attachments on and off?
4. Do the side view, top-down view and in-game size agree (same part positions on the same axis)?
5. Do the hand positions (1 trigger, 2 support) land on real grips?
6. Is the style consistent with the rest of the set and not generic? Does it fit the weapon's role?
7. Crop and look at close-ups. If a crop or label is wrong, or part of the image is cut off, fix it first.
8. Say honestly what is still weak when presenting.

- Mags must continue the grip/well rake (no crooked mags); pouches/accessories mount on sensible parts (not on the barrel/handguard heat zone); grip texture dots must stay inside the grip outline (use stipple_poly).
- Check trigger guard + trigger clear the magazine/ammo box (zoom on mid-grey bg, 4x); guards end ~14px ahead of grip, mags sit forward of that.
- Reference first (Doc): web-search real firearms before designing/redrawing. Real rules: pistol mag lives inside the grip (magwell at grip bottom, flared); rifle guard ends flush on the magwell rear wall; bullpup = grip ahead of mag, port near face, receiver is the stock.
- VISUAL PASS REQUIRED before sending: render each gun side+top at 2x on mid-grey (v*.png via the loop), view EVERY one, write result per gun. Check: trigger gap to mag >= finger width, guard closes around trigger, under-barrel parts drawn first in top view, no floating parts, Doorkicker keeps TWO triggers.
- ONE trigger per gun (Doc final, incl. Doorkicker). Trigger blade = vertical crescent "(" : concave toward the finger (middle nearer the grip), per curved-trigger refs; guard closes around it.
- Reference images from Doc (10:32Z, 5 sheets of illustrated guns: AK/pump/revolver/Uzi/MP5/AUG/M16): guards are CLOSED loops from grip front edge to magwell/receiver underside, trigger inside; mag enters body flush; use guard_loop() in lib.py.
