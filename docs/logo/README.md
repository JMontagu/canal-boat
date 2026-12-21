# Navigation logo

- `navigation-logo.svg`: the wordmark, with the seal on the left, on a parchment panel. It is the README's header.
- `navigation-mark.svg`: the seal on its own: an engraved humpbacked bridge over the canal, lettered "Navigation" and "Anno MDCCXCIII" (1793).
- `navigation-icon.svg`: the seal's bridge and water, redrawn bold for small sizes. It is the page's favicon, inlined in `index.html`.

The colours are the survey's iron-gall ink (`#2b2015`) and parchment (`#f1e4c2`).

The lettering is IM Fell English by Igino Marini, under the SIL Open Font License 1.1 (`OFL-IM-Fell.txt`). It is converted to outlines, so the SVGs need no fonts.

To redraw them, run `make_logo.py` with fontTools (`pip install fonttools`). Its first argument is a folder holding `IMFeENsc28P.ttf`, `IMFeENrm28P.ttf` and `IMFeENit28P.ttf` (from [google/fonts](https://github.com/google/fonts/tree/main/ofl/imfellenglish)), and its second is the folder to write to:

```
python make_logo.py <fonts> docs/logo
```

If you change the favicon, inline it in `index.html` again.
