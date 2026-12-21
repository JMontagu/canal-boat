"""Draws the Navigation logo as SVG: an engraved emblem (an arch bridge over a canal, in a
ringed seal lettered round) and a wordmark. Lettering is converted to paths from IM Fell
English (SIL OFL 1.1), so the SVGs need no fonts."""

import math
import sys
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

FONTS = sys.argv[1]
OUT = sys.argv[2]
INK = '#2b2015'
PAPER = '#f1e4c2'
WASH = '#e6d3a4'


class Face:
    def __init__(self, path):
        self.f = TTFont(path)
        self.gs = self.f.getGlyphSet()
        self.cmap = self.f.getBestCmap()
        self.upm = self.f['head'].unitsPerEm
        self.hmtx = self.f['hmtx']

    def adv(self, ch, size, track=0.0):
        g = self.cmap[ord(ch)]
        return self.hmtx[g][0] * size / self.upm + track * size

    def width(self, text, size, track=0.0):
        return sum(self.adv(c, size, track) for c in text) - track * size

    def glyph(self, ch, transform):
        """Path data for one glyph under an affine transform (font units -> svg)."""
        pen = SVGPathPen(self.gs, ntos=lambda v: ('%.1f' % v).rstrip('0').rstrip('.'))
        self.gs[self.cmap[ord(ch)]].draw(TransformPen(pen, transform))
        return pen.getCommands()

    def line(self, text, x, y, size, track=0.0, anchor='start'):
        """A line of text with its baseline at y."""
        w = self.width(text, size, track)
        if anchor == 'middle':
            x -= w / 2
        s = size / self.upm
        out = []
        for c in text:
            if c != ' ':
                out.append(self.glyph(c, (s, 0, 0, -s, x, y)))
            x += self.adv(c, size, track)
        return ' '.join(out)

    def arc(self, text, cx, cy, r, size, centre_deg, track=0.0, outside=True):
        """Text along a circle, centred at an angle (0 = top, clockwise), upright for the reader:
        round the top it reads outside-in, round the bottom inside-out."""
        s = size / self.upm
        total = self.width(text, size, track)
        out = []
        # Distance along the arc at the baseline.
        pos = -total / 2
        for c in text:
            a = self.adv(c, size, track)
            mid = pos + a / 2
            if outside:
                ang = math.radians(centre_deg) + mid / r
                # Baseline point, glyph upright pointing away from the centre.
                bx = cx + r * math.sin(ang)
                by = cy - r * math.cos(ang)
                rot = ang
            else:
                ang = math.radians(centre_deg) - mid / r
                bx = cx + r * math.sin(ang)
                by = cy - r * math.cos(ang)
                rot = ang + math.pi
            if c != ' ':
                cs, sn = math.cos(rot), math.sin(rot)
                # Place the glyph's centre of advance on the baseline point, rotated.
                ox = -a / 2
                # x' = cs*(s*u + ox) - sn*(-s*v) + bx ; y' = sn*(s*u + ox) + cs*(-s*v) + by
                t = (cs * s, sn * s, sn * s, -cs * s, bx + cs * ox, by + sn * ox)
                out.append(self.glyph(c, t))
            pos += a
        return ' '.join(out)


def bridge(cx, base, span, rise, h):
    """An engraved humpbacked arch bridge, its water line at `base`, centred on cx."""
    p = []
    # Sizes from the arch: the deck humps over its crown, the abutments reach out either side.
    ar = span * 0.31  # arch radius
    ring = ar * 0.25
    spring = base - ar * 0.22  # springing line, a little above the water
    outer = ar + ring
    ab = span * 0.92  # abutments out to here either side
    deck_hi = spring - outer - h * 0.45  # deck over the crown
    deck_lo = base - h * 0.15  # deck at the ends, coming down to the banks
    # Deck and parapet: a gentle hump.
    def hump(y_end, y_mid, x0, x1):
        return f'M{x0:.1f},{y_end:.1f} Q{cx:.1f},{2 * y_mid - y_end:.1f} {x1:.1f},{y_end:.1f}'

    par_hi = deck_hi - h * 0.75
    par_lo = deck_lo - h * 0.75
    stones = []
    # Spandrel walls: the outline of the bridge face, from the abutment ends up to the parapet.
    face = (
        f'M{cx - ab:.1f},{base:.1f} L{cx - ab:.1f},{par_lo:.1f} '
        f'Q{cx:.1f},{2 * par_hi - par_lo:.1f} {cx + ab:.1f},{par_lo:.1f} L{cx + ab:.1f},{base:.1f}'
    )
    p.append(f'<path d="{face} Z" fill="{WASH}" stroke="none"/>')
    # The arch opening, filled with paper, then hatched water inside.
    opening = (
        f'M{cx - ar:.1f},{base:.1f} L{cx - ar:.1f},{spring:.1f} '
        f'A{ar:.1f},{ar:.1f} 0 0 1 {cx + ar:.1f},{spring:.1f} L{cx + ar:.1f},{base:.1f} Z'
    )
    p.append(f'<path d="{opening}" fill="{PAPER}" stroke="none"/>')
    # Shadow under the arch: close diagonal hatching.
    p.append('<clipPath id="arch"><path d="' + opening + '"/></clipPath>')
    hatch = []
    for i in range(-20, 30):
        x = cx - ar + i * 6
        hatch.append(f'M{x:.1f},{spring - ar:.1f} l{-ar * 1.4:.1f},{ar * 1.4:.1f}')
    p.append(
        f'<path d="{" ".join(hatch)}" stroke="{INK}" stroke-width="1.6" clip-path="url(#arch)" '
        f'opacity="0.75"/>'
    )
    # Coursed stone on the spandrels: horizontal courses, clipped to the face minus the arch.
    courses = []
    y = base - 9
    while y > par_hi:
        courses.append(f'M{cx - ab:.1f},{y:.1f} H{cx + ab:.1f}')
        y -= 11
    p.append(
        '<clipPath id="face"><path d="' + face + ' Z"/></clipPath>'
        f'<path d="{" ".join(courses)}" stroke="{INK}" stroke-width="1.1" clip-path="url(#face)" '
        f'opacity="0.55"/>'
    )
    p.append(f'<path d="{opening}" fill="none" stroke="none"/>')
    # Arch ring and voussoirs.
    vous = []
    n = 13
    for i in range(n + 1):
        t = math.pi * i / n
        x0 = cx - math.cos(t) * ar
        y0 = spring - math.sin(t) * ar
        x1 = cx - math.cos(t) * outer
        y1 = spring - math.sin(t) * outer
        vous.append(f'M{x0:.1f},{y0:.1f} L{x1:.1f},{y1:.1f}')
    p.append(
        f'<path d="M{cx - outer:.1f},{spring:.1f} A{outer:.1f},{outer:.1f} 0 0 1 {cx + outer:.1f},{spring:.1f} '
        f'L{cx + outer:.1f},{spring:.1f} L{cx + ar:.1f},{spring:.1f} A{ar:.1f},{ar:.1f} 0 0 0 '
        f'{cx - ar:.1f},{spring:.1f} Z" fill="{PAPER}" stroke="none"/>'
    )
    p.append(f'<path d="{" ".join(vous)}" stroke="{INK}" stroke-width="2"/>')
    p.append(
        f'<path d="M{cx - outer:.1f},{spring:.1f} A{outer:.1f},{outer:.1f} 0 0 1 {cx + outer:.1f},{spring:.1f} '
        f'M{cx - ar:.1f},{base:.1f} L{cx - ar:.1f},{spring:.1f} A{ar:.1f},{ar:.1f} 0 0 1 {cx + ar:.1f},{spring:.1f} '
        f'L{cx + ar:.1f},{base:.1f}" fill="none" stroke="{INK}" stroke-width="3"/>'
    )
    # Keystone.
    p.append(
        f'<path d="M{cx - 6:.1f},{spring - ar:.1f} L{cx - 8:.1f},{spring - outer - 3:.1f} '
        f'L{cx + 8:.1f},{spring - outer - 3:.1f} L{cx + 6:.1f},{spring - ar:.1f} Z" '
        f'fill="{PAPER}" stroke="{INK}" stroke-width="2"/>'
    )
    # String course and parapet.
    p.append(
        f'<path d="{hump(deck_lo, deck_hi, cx - ab - 6, cx + ab + 6)} {hump(par_lo, par_hi, cx - ab, cx + ab)}" '
        f'fill="none" stroke="{INK}" stroke-width="3"/>'
    )
    # Parapet coping caps.
    p.append(
        f'<path d="{hump(par_lo - 5, par_hi - 5, cx - ab - 3, cx + ab + 3)}" fill="none" '
        f'stroke="{INK}" stroke-width="2"/>'
    )
    # Outline of the face's ends.
    p.append(
        f'<path d="M{cx - ab:.1f},{base:.1f} L{cx - ab:.1f},{par_lo - 5:.1f} '
        f'M{cx + ab:.1f},{base:.1f} L{cx + ab:.1f},{par_lo - 5:.1f}" stroke="{INK}" stroke-width="3"/>'
    )
    return '\n'.join(p)


def water(cx, top, half, rows):
    """Engraved water: rows of wavering lines, shorter as they go down."""
    out = []
    for i in range(rows):
        y = top + 8 + i * 9
        w = half * (1 - i * 0.12)
        d = [f'M{cx - w:.1f},{y:.1f}']
        x = cx - w
        k = 0
        while x < cx + w - 1:
            step = min(12, cx + w - x)
            d.append(f'q{step / 2:.1f},{-3 if k % 2 == 0 else 3} {step:.1f},0')
            x += step
            k += 1
        out.append(' '.join(d))
    return f'<path d="{" ".join(out)}" fill="none" stroke="{INK}" stroke-width="2" stroke-linecap="round"/>'


def star(cx, cy, r):
    """A small eight-pointed compass star."""
    pts = []
    for i in range(16):
        a = math.pi * i / 8
        rr = r if i % 2 == 0 else r * (0.32 if i % 4 == 1 or i % 4 == 3 else 0.32)
        if i % 4 == 2:
            rr = r * 0.6
        pts.append(f'{cx + rr * math.sin(a):.1f},{cy - rr * math.cos(a):.1f}')
    return f'<path d="M{" L".join(pts)} Z" fill="{INK}"/>'


def diamond(cx, cy, r):
    return (
        f'<path d="M{cx:.1f},{cy - r:.1f} L{cx + r * 0.6:.1f},{cy:.1f} L{cx:.1f},{cy + r:.1f} '
        f'L{cx - r * 0.6:.1f},{cy:.1f} Z" fill="{INK}"/>'
    )


def emblem(sc, rm):
    """The seal, in a 512 x 512 box."""
    cx = cy = 256
    R = 246
    band_out, band_in = 228, 178
    parts = [
        f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="{PAPER}" stroke="{INK}" stroke-width="7"/>',
        f'<circle cx="{cx}" cy="{cy}" r="{band_out}" fill="none" stroke="{INK}" stroke-width="2.5"/>',
        f'<circle cx="{cx}" cy="{cy}" r="{band_in}" fill="none" stroke="{INK}" stroke-width="2.5"/>',
        f'<circle cx="{cx}" cy="{cy}" r="{band_in - 7}" fill="none" stroke="{INK}" stroke-width="1.2"/>',
    ]
    # The lettering round the band.
    size = 34
    top = sc.arc('NAVIGATION', cx, cy, 190, size, 0, track=0.16)
    bottom = sc.arc('ANNO MDCCXCIII', cx, cy, 216, 26, 180, track=0.12, outside=False)
    parts.append(f'<path d="{top} {bottom}" fill="{INK}"/>')
    for deg in (-90, 90):
        a = math.radians(deg)
        parts.append(diamond(cx + 203 * math.sin(a), cy - 203 * math.cos(a), 9))
    # The field: a compass star, the bridge and its water.
    parts.append(star(cx, 132, 22))
    parts.append(bridge(cx, 330, 190, 34, 28))
    parts.append(water(cx, 330, 150, 5))
    # Banks: a ground line either side of the water.
    parts.append(
        f'<path d="M{cx - 172},{330} H{cx - 152} M{cx + 152},{330} H{cx + 172}" stroke="{INK}" '
        f'stroke-width="3" stroke-linecap="round"/>'
    )
    return '\n'.join(parts)


def svg(w, h, body, title):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
        f'role="img" aria-label="{title}">\n<title>{title}</title>\n{body}\n</svg>\n'
    )


sc = Face(f'{FONTS}/IMFeENsc28P.ttf')
rm = Face(f'{FONTS}/IMFeENrm28P.ttf')
it = Face(f'{FONTS}/IMFeENit28P.ttf')

mark = emblem(sc, rm)
open(f'{OUT}/navigation-mark.svg', 'w').write(svg(512, 512, mark, 'Navigation'))

# The wordmark: the seal at the left, the name and a line beneath, on transparent ground.
W, H = 1400, 420
name = sc.line('NAVIGATION', 430, 250, 150, track=0.06)
nw = sc.width('NAVIGATION', 150, 0.06)
rule_y = 290
sub = it.line('A canal-building puzzle in the age of Canal Mania', 430 + nw / 2, 345, 40, anchor='middle')
word = (
    f'<rect x="0" y="0" width="{int(430 + nw + 50)}" height="{H}" rx="28" fill="{PAPER}"/>\n'
    f'<rect x="10" y="10" width="{int(430 + nw + 30)}" height="{H - 20}" rx="20" fill="none" '
    f'stroke="{INK}" stroke-width="2"/>\n'
    f'<g transform="translate(36,44) scale(0.65)">{mark}</g>\n'
    f'<path d="{name}" fill="{INK}"/>\n'
    f'<path d="M430,{rule_y} H{430 + nw / 2 - 22:.1f} M{430 + nw / 2 + 22:.1f},{rule_y} H{430 + nw:.1f}" '
    f'stroke="{INK}" stroke-width="2.5"/>\n'
    f'{diamond(430 + nw / 2, rule_y, 10)}\n'
    f'<path d="{sub}" fill="{INK}"/>'
)
W = int(430 + nw + 50)
open(f'{OUT}/navigation-logo.svg', 'w').write(svg(W, H, word, 'Navigation'))
print('wrote', OUT, 'wordmark width', W)

# The favicon: the seal's bridge over water, redrawn bold, since a tab is too small for the
# engraving or the lettering.
icon = (
    f'<circle cx="256" cy="256" r="236" fill="{PAPER}" stroke="{INK}" stroke-width="40"/>\n'
    # Humped deck, sweeping down to the banks.
    f'<path d="M70,318 Q256,120 442,318" fill="none" stroke="{INK}" stroke-width="34" '
    f'stroke-linecap="round"/>\n'
    # The arch, with the water showing under it.
    f'<path d="M168,330 V300 A88,88 0 0 1 344,300 V330" fill="none" stroke="{INK}" '
    f'stroke-width="34"/>\n'
    f'<path d="M110,380 q36,-22 72,0 t72,0 t72,0 t72,0" fill="none" stroke="{INK}" '
    f'stroke-width="24" stroke-linecap="round"/>\n'
    f'<path d="M160,428 q32,-18 64,0 t64,0 t64,0" fill="none" stroke="{INK}" '
    f'stroke-width="20" stroke-linecap="round"/>'
)
open(f'{OUT}/navigation-icon.svg', 'w').write(svg(512, 512, icon, 'Navigation'))
