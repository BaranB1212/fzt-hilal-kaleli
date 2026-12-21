import math
import os
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "public")
SIZE = 1024  # High-res master canvas, downsampled with LANCZOS for crisp anti-aliasing

def lerp(a, b, t):
    return int(round(a + (b - a) * t))

def make_bg(size):
    """Full-bleed opaque diagonal gradient (#2B5046 -> #1C352E) so iOS never shows black corners."""
    c1 = (0x2B, 0x50, 0x46)
    c2 = (0x1C, 0x35, 0x2E)
    img = Image.new("RGBA", (size, size), c1 + (255,))
    px = img.load()
    denom = float(2 * (size - 1))
    for y in range(size):
        for x in range(size):
            t = (x + y) / denom
            px[x, y] = (lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t), 255)
    return img

def find_font(candidates, size):
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()

def draw_tracked_text(draw, text, y, font, fill, tracking, canvas_width):
    widths = [draw.textbbox((0, 0), ch, font=font)[2] - draw.textbbox((0, 0), ch, font=font)[0] for ch in text]
    total_w = sum(widths) + tracking * (len(text) - 1)
    x = (canvas_width - total_w) / 2.0
    for ch, w in zip(text, widths):
        draw.text((x, y), ch, font=font, fill=fill)
        x += w + tracking

def leaf_points(cx, cy, length, width, angle_deg, steps=24):
    """Draws a smooth pointed botanical leaf polygon rotated by angle_deg."""
    rad = math.radians(angle_deg)
    cos_a, sin_a = math.cos(rad), math.sin(rad)
    pts = []
    # Right edge
    for i in range(steps + 1):
        t = i / steps
        ly = -length / 2 + t * length
        lx = math.sin(t * math.pi) * (width / 2)
        rx = cx + lx * cos_a - ly * sin_a
        ry = cy + lx * sin_a + ly * cos_a
        pts.append((rx, ry))
    # Left edge
    for i in range(steps, -1, -1):
        t = i / steps
        ly = -length / 2 + t * length
        lx = -math.sin(t * math.pi) * (width / 2)
        rx = cx + lx * cos_a - ly * sin_a
        ry = cy + lx * sin_a + ly * cos_a
        pts.append((rx, ry))
    return pts

def render_master():
    base = make_bg(SIZE)
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    # Outer gold seal ring & subtle inner cream ring
    outer_pad = 92
    draw.ellipse(
        [outer_pad, outer_pad, SIZE - outer_pad, SIZE - outer_pad],
        outline=(0xD8, 0xBB, 0x8B, 175),
        width=7,
    )
    inner_pad = 122
    draw.ellipse(
        [inner_pad, inner_pad, SIZE - inner_pad, SIZE - inner_pad],
        outline=(0xFA, 0xF8, 0xF5, 48),
        width=4,
    )

    # Top 3-leaf botanical olive crest
    draw.polygon(leaf_points(SIZE / 2, 238, 128, 48, 0), fill=(0xDF, 0xC4, 0x96, 235))
    draw.polygon(leaf_points(SIZE / 2 - 74, 266, 92, 36, -34), fill=(0xC9, 0xA8, 0x75, 165))
    draw.polygon(leaf_points(SIZE / 2 + 74, 266, 92, 36, 34), fill=(0xC9, 0xA8, 0x75, 165))

    # Serif HK monogram
    hk_font = find_font(
        [
            r"C:\Windows\Fonts\georgia.ttf",
            r"C:\Windows\Fonts\times.ttf",
            r"C:\Windows\Fonts\palatino.ttf",
        ],
        340,
    )
    draw_tracked_text(draw, "HK", 365, hk_font, (0xFA, 0xF8, 0xF5, 255), tracking=22, canvas_width=SIZE)

    # Gold divider line
    line_y = 720
    draw.line([(312, line_y), (SIZE - 312, line_y)], fill=(0xD8, 0xBB, 0x8B, 195), width=6)

    # Tracked FZT micro-label
    fzt_font = find_font(
        [
            r"C:\Windows\Fonts\seguisb.ttf",
            r"C:\Windows\Fonts\arialbd.ttf",
            r"C:\Windows\Fonts\calibrib.ttf",
        ],
        78,
    )
    draw_tracked_text(draw, "FZT", 756, fzt_font, (0xE7, 0xD3, 0xB0, 255), tracking=32, canvas_width=SIZE)

    composed = Image.alpha_composite(base, overlay).convert("RGB")
    return composed

def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    master = render_master()
    targets = [
        ("apple-touch-icon.png", 180),
        ("icon-192.png", 192),
        ("icon-512.png", 512),
        ("favicon-32.png", 32),
    ]
    for name, dim in targets:
        out = master.resize((dim, dim), Image.Resampling.LANCZOS)
        path = os.path.join(OUT_DIR, name)
        out.save(path, format="PNG", optimize=True)
        print(f"Generated {name} ({dim}x{dim}, {os.path.getsize(path)} bytes)")

if __name__ == "__main__":
    main()
