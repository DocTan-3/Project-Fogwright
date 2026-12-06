# Gun art pipeline

The approved gun drawings were made as Python-generated SVG on branch `claude/project-thread-z3tzdj`
(`squad-defense/design-art/`). `extract-fragments.py` imports those modules, takes the final side and
top-down drawing of every approved gun, and `render-fragments.cjs` rasterises each one tightly cropped
(transparent, 2x) into `png/` with a `man.json` of bounding boxes in drawing units.
`pack-sprites.py` then shrinks them and writes `art/gun-sprite-data.js` (data URIs, so the single-file
build needs no extra files) plus PNGs in `art/guns/`.

Paths inside the scripts point at /tmp/da (a `git archive` of design-art) and /tmp/work; adjust to re-run.
