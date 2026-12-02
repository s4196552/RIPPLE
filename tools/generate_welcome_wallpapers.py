"""Render four gradient-only welcome wallpapers for the Ripple app."""

from pathlib import Path
import math

from PIL import Image, ImageChops, ImageDraw


W, H = 1024, 1536
CX, CY = W // 2, round(H * 0.36)
OUT = Path("assets/welcome-wallpapers")
RESAMPLE = Image.Resampling.BICUBIC


def blend(a, b, t):
    return tuple(round(x * (1 - t) + y * t) for x, y in zip(a, b))


def background():
    top, bottom = (31, 7, 102), (11, 9, 24)
    image = Image.new("RGB", (W, H))
    draw = ImageDraw.Draw(image)
    for y in range(H):
        color = blend(top, bottom, y / (H - 1))
        draw.line((0, y, W, y), fill=color)
    return add_glow(image, CX, CY, 590, 300, (27, 66, 169), 0.88)


def radial_mask(cx, cy, rx, ry, curve):
    """Create a smooth elliptical gradient field using Pillow's radial map."""
    rx, ry = max(1, round(rx)), max(1, round(ry))
    radial = Image.radial_gradient("L").resize((rx * 2, ry * 2), RESAMPLE)
    # Pillow's radial map reaches 255 at the corners and about 180 at each axis.
    def edge_fade(distance):
        t = max(0.0, min(1.0, (1.0 - distance) / 0.18))
        return t * t * (3 - 2 * t)

    lut = [max(0, min(255, round(255 * curve(v / 180) * edge_fade(v / 180)))) for v in range(256)]
    shaped = radial.point(lut)
    full = Image.new("L", (W, H), 0)
    full.paste(shaped, (round(cx - rx), round(cy - ry)))
    return full


def add_field(image, cx, cy, rx, ry, color, alpha=1.0, curve=None, fade=None):
    if curve is None:
        curve = lambda d: math.exp(-2.2 * d * d)
    mask = radial_mask(cx, cy, rx, ry, curve).point(
        [max(0, min(255, round(v * alpha))) for v in range(256)]
    )
    if fade is not None:
        mask = ImageChops.multiply(mask, fade)
    layer = Image.new("RGBA", (W, H), (*color, 0))
    layer.putalpha(mask)
    return Image.alpha_composite(image.convert("RGBA"), layer)


def add_glow(image, cx, cy, rx, ry, color, alpha, fade=None):
    extent = 1.45
    return add_field(image, cx, cy, rx*extent, ry*extent, color, alpha, fade=fade)


def add_soft_rings(image, cx, cy, rx, ry, rings, fade=None):
    """Layer broad, feathered annular gradients, with no drawn outlines."""
    result = image.convert("RGBA")
    extent = 1.35
    for fraction, width, color, alpha in rings:
        curve = lambda d, f=fraction/extent, s=width/extent: math.exp(-0.5 * ((d - f) / s) ** 2)
        result = add_field(result, cx, cy, rx*extent, ry*extent, color, alpha, curve, fade)
    return result


def lower_fade(start=850, end=1190):
    strip = Image.new("L", (1, H))
    strip.putdata([255 if y <= start else 0 if y >= end else round(255 * (1 - (y-start)/(end-start))) for y in range(H)])
    return strip.resize((W, H), RESAMPLE)


def pond():
    image = background()
    image = add_glow(image, CX, CY, 470, 205, (33, 161, 228), 0.25)
    rings = [
        (0.14, 0.060, (145, 211, 250), 0.19),
        (0.28, 0.052, (66, 143, 221), 0.25),
        (0.43, 0.047, (33, 161, 228), 0.22),
        (0.59, 0.045, (48, 111, 210), 0.18),
        (0.76, 0.044, (33, 128, 211), 0.14),
        (0.94, 0.043, (39, 91, 181), 0.11),
    ]
    return add_soft_rings(image, CX, CY, 510, 215, rings).convert("RGB")


def crossing():
    image = background()
    fade = lower_fade()
    sources = [
        (100, 175, 0.77, (33, 133, 214)),
        (924, 175, 0.77, (37, 119, 207)),
        (CX, CY, 1.0, (91, 175, 232)),
    ]
    for sx, sy, strength, color in sources:
        rings = [
            (0.19, 0.065, color, 0.17 * strength),
            (0.39, 0.060, (42, 105, 202), 0.16 * strength),
            (0.61, 0.055, (47, 143, 220), 0.13 * strength),
            (0.84, 0.050, (34, 115, 201), 0.10 * strength),
        ]
        image = add_soft_rings(image, sx, sy, 760, 500, rings, fade)
    return image.convert("RGB")


def light():
    image = background()
    # A diffuse upper-left reflection rolls over the ripple's smooth gradients.
    image = add_glow(image, CX - 150, CY - 110, 460, 260, (131, 200, 247), 0.29)
    image = add_glow(image, CX - 190, CY - 135, 270, 155, (205, 235, 255), 0.20)
    rings = [
        (0.12, 0.075, (209, 237, 255), 0.22),
        (0.26, 0.065, (105, 187, 240), 0.28),
        (0.42, 0.057, (54, 149, 226), 0.29),
        (0.59, 0.052, (38, 117, 207), 0.24),
        (0.77, 0.050, (42, 104, 193), 0.20),
        (0.95, 0.048, (35, 91, 180), 0.15),
    ]
    image = add_soft_rings(image, CX, CY, 510, 220, rings)
    return image.convert("RGB")


def tide():
    image = background()
    # Quiet, slightly offset gradient contours suggest a shifting tide field.
    rings = [
        (0.12, 0.070, (70, 148, 219), 0.12),
        (0.23, 0.064, (111, 183, 235), 0.17),
        (0.35, 0.057, (40, 119, 205), 0.12),
        (0.48, 0.055, (113, 186, 235), 0.18),
        (0.61, 0.052, (38, 118, 209), 0.13),
        (0.74, 0.049, (103, 174, 226), 0.17),
        (0.88, 0.047, (33, 108, 194), 0.12),
        (1.03, 0.045, (82, 155, 218), 0.10),
    ]
    image = add_soft_rings(image, CX + 15, CY + 18, 505, 225, rings)
    image = add_glow(image, CX + 110, CY + 10, 300, 145, (33, 161, 228), 0.12)
    return image.convert("RGB")


def save(image, name):
    OUT.mkdir(parents=True, exist_ok=True)
    image.save(OUT / name, "PNG", optimize=True)


if __name__ == "__main__":
    save(pond(), "01-pond.png")
    save(crossing(), "02-crossing.png")
    save(light(), "03-light.png")
    save(tide(), "04-tide.png")
