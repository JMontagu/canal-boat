# Look-book

The approved direction for the Picturesque refresh ([look-and-feel](../../specs/systems/look-and-feel.md)):
its palette, brushwork and natural things, after the paintings in [reference-art](../reference-art/).

The pictures are renders of a trial scene under the game's kind of light and tone mapping, made
before the build. They are not the game, nor the studio contact sheets that AC-9 asks for. Where
a picture and the spec disagree, the spec wins.

![The valley](valley.jpg)

## Approved by the owner, 2026-12-23

- **Grass:** golden olive, nearest to the sunlit meadow in _Flatford Mill_. A greener option was
  turned down.
- **Trees, wildflowers and brushwork:** as shown.
- **Water:** still, because it is a canal: no streaks, ripples or glints. A soft reflection of the
  painted sky, darker along both banks, brown-green looking down into it.
- **Sky:** a calm summer sky with a touch of drama: one bank of slate grey, edged in bright cream,
  on the side away from the sun.

## Palette

Starting values, to be refined in the studio. The path began as `#b59d72`, as in the pictures
below, and was made paler there because it was hard to pick out from the golden grass.

| What             | Setting           | Before    | New       |
| ---------------- | ----------------- | --------- | --------- |
| Low grass        | `look.grassLow`   | `#6f9f55` | `#9c9c52` |
| High grass       | `look.grassHigh`  | `#c2b46c` | `#d0b66e` |
| Soil and spoil   | `look.soil`       | `#8a6a4a` | `#776349` |
| Village path     | `look.pathColor`  | `#a48a66` | `#c2a488` |
| Water            | `look.waterColor` | `#4d9fb5` | `#3f4229` |
| Foliage, light   | new               | `#5f8c46` | `#8d9148` |
| Foliage, dark    | new               | `#46703a` | `#37431f` |
| Bark             | new               | `#5a4330` | `#6a5641` |
| Sky blue         | new               | `#9cc3dc` | `#8ba5c0` |
| Cloud            | new               | none      | `#f4ead6` |
| Horizon and haze | new               | `#f1dfc2` | `#e8dfcd` |
| Shadow tint      | new               | `#c3dcec` | `#a9b7d2` |

Wildflowers, in the order of `FLOWER_COLORS`: `#b05870`, `#cfb058`, `#e9e2d2`, `#81779e`,
`#7d92ab`, `#b8674a`. The paper flowers keep today's colours.

## Pictures

|                                                                              |                                                                                           |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| ![Trees](trees.jpg) Oak, poplar and willow                                   | ![Wildflowers](wildflowers.jpg) Wildflowers and tufts, closer than the game's camera goes |
| ![Water](water.jpg) Still water                                              | ![Sky](sky.jpg) The grey bank over the valley                                             |
| ![Player's view](player-view.jpg) From the player's height, with cloud shade | ![Contour ink](contour-ink.jpg) Contour ink, and a stand-in for the survey strip          |
| ![Sky, looking up](sky-grey-bank.jpg) The grey bank, looking up              | ![Foliage](texture-foliage.jpg) Foliage                                                   |

|                                      |                                        |                                          |                                     |
| ------------------------------------ | -------------------------------------- | ---------------------------------------- | ----------------------------------- |
| ![](texture-grass-low.jpg) Low grass | ![](texture-grass-high.jpg) High grass | ![](texture-cloud-shade.jpg) Cloud shade | ![](texture-slope.jpg) Steep ground |
| ![](texture-soil.jpg) Soil           | ![](texture-path.jpg) Path             | ![](texture-bark.jpg) Bark               | ![](texture-water.jpg) Water        |

## Studio contact sheets

The game's own view code, under its own light, haze and cloud shade (`npm run studio:sheet`), for
the owner's approval (look-and-feel AC-9).

![Ground](studio/ground.jpg)
![Trees](studio/trees.jpg)
![Wildflowers](studio/flowers.jpg)
![Grass tufts](studio/grass.jpg)
![Water](studio/water.jpg)
![Sky](studio/sky.jpg)
