import os
import json
from PIL import Image

OUT_PORTRAITS = os.path.join("assets", "portraits")
OUT_AVATARS = os.path.join("assets", "avatars")
OUT_SKILLS = os.path.join("assets", "skills")

for d in (OUT_PORTRAITS, OUT_AVATARS, OUT_SKILLS):
    os.makedirs(d, exist_ok=True)

# Exact panel boxes (x0, y0, x1, y1) inside 1408x768 sheets.
# Layout A: Naruto & Sasuke (1 tall left + 2x2 right)
# Layout B: 5 equal vertical panels (Sakura, Kakashi, Hinata, Kiba, Shino, Yamato)

def find_inner_box(im, x0, y0, x1, y1):
    """Trim outer dark frame/border to get clean artwork inside a panel."""
    px = im.load()
    # Find bright/non-border pixels inside region
    # Start slightly inward from borders
    cx0, cy0, cx1, cy1 = x0, y0, x1, y1
    def is_border_color(r, g, b, a):
        if a < 128:
            return True
        # Dark blue-navy frame or very dark black border or grey frame
        if r < 22 and g < 26 and b < 36:
            return True
        # Solid steel blue outer bg on sheets (approx 20-45, 32-65, 55-100)
        if 15 <= r <= 55 and 25 <= g <= 75 and 45 <= b <= 110 and abs(b - r) > 18:
            return True
        return False

    # Sample horizontal scan to tighten x0, x1
    mid_y_range = range(y0 + (y1 - y0) // 4, y1 - (y1 - y0) // 4, 4)
    for x in range(x0, (x0 + x1) // 2):
        non_b = sum(1 for y in mid_y_range if not is_border_color(*px[x, y]))
        if non_b > len(mid_y_range) * 0.6:
            cx0 = x
            break
    for x in range(x1 - 1, (x0 + x1) // 2, -1):
        non_b = sum(1 for y in mid_y_range if not is_border_color(*px[x, y]))
        if non_b > len(mid_y_range) * 0.6:
            cx1 = x + 1
            break

    # Tighten y0, y1
    mid_x_range = range(cx0 + (cx1 - cx0) // 6, cx1 - (cx1 - cx0) // 6, 4)
    for y in range(y0, (y0 + y1) // 2):
        non_b = sum(1 for x in mid_x_range if not is_border_color(*px[x, y]))
        if non_b > len(mid_x_range) * 0.6:
            cy0 = y
            break
    for y in range(y1 - 1, (y0 + y1) // 2, -1):
        non_b = sum(1 for x in mid_x_range if not is_border_color(*px[x, y]))
        if non_b > len(mid_x_range) * 0.6:
            cy1 = y + 1
            break

    # Small safety inset to remove 1-3px black outline edge
    inset = 5
    return (
        min(cx0 + inset, cx1 - 10),
        min(cy0 + inset, cy1 - 10),
        max(cx1 - inset, cx0 + 10),
        max(cy1 - inset, cy0 + 10),
    )

def save_crop(im, box, out_path, max_size=None):
    crop = im.crop(box).convert("RGB")
    if max_size:
        crop.thumbnail(max_size, Image.Resampling.NEAREST)
    crop.save(out_path, optimize=True)
    return crop

def make_avatar(portrait_im, out_path, top_bias=0.05):
    w, h = portrait_im.size
    side = min(w, int(h * 0.52))
    left = max(0, (w - side) // 2)
    top = max(0, int(h * top_bias))
    box = (left, top, left + side, min(h, top + side))
    av = portrait_im.crop(box).resize((160, 160), Image.Resampling.NEAREST)
    av.save(out_path, optimize=True)

# Layout A coordinates (1408x768)
layout_a_naruto = {
    "portrait": (36, 36, 434, 650),
    "s1": (488, 36, 908, 326),
    "s2": (956, 36, 1374, 326),
    "s3": (488, 404, 908, 678),
    "s4": (956, 404, 1374, 678),
}

layout_a_sasuke = {
    "portrait": (36, 36, 290, 616),
    "s1": (336, 36, 868, 336),
    "s2": (896, 36, 1376, 336),
    "s3": (336, 402, 868, 682),
    "s4": (896, 402, 1376, 682),
}

# Layout B coordinates (5 vertical panels)
layout_b = {
    "portrait": (26, 66, 264, 632),
    "s1": (298, 66, 536, 632),
    "s2": (572, 66, 812, 632),
    "s3": (848, 66, 1090, 632),
    "s4": (1124, 66, 1378, 632),
}

sheets = [
    ("naruto", "naruto_shipuuden.png", layout_a_naruto, 0.04),
    ("sasuke", "sasuke.png", layout_a_sasuke, 0.04),
    ("sakura", "sakura.png", layout_b, 0.05),
    ("kakashi", "kakashi.png", layout_b, 0.04),
    ("hinata", "hinata.png", layout_b, 0.06),
    ("kiba", "kiba.png", layout_b, 0.08),
    ("shino", "shino.png", layout_b, 0.06),
    ("yamato", "yamato.png", layout_b, 0.05),
]

for cid, fname, layout, top_bias in sheets:
    im = Image.open(os.path.join("character_design", fname)).convert("RGBA")
    pbox = layout["portrait"]
    # Trim inner border gently for clean portrait
    inner_p = find_inner_box(im, *pbox)
    # Guard against over-trimming dark scenes (like Sasuke / Shino)
    if (inner_p[2] - inner_p[0]) < (pbox[2] - pbox[0]) * 0.65 or (inner_p[3] - inner_p[1]) < (pbox[3] - pbox[1]) * 0.65:
        inner_p = (pbox[0] + 12, pbox[1] + 12, pbox[2] - 12, pbox[3] - 12)
    portrait_im = save_crop(im, inner_p, os.path.join(OUT_PORTRAITS, f"{cid}.png"), max_size=(360, 560))
    make_avatar(portrait_im, os.path.join(OUT_AVATARS, f"{cid}.png"), top_bias=top_bias)

    for s_key in ("s1", "s2", "s3", "s4"):
        sbox = layout[s_key]
        # Use direct clean inset so dark skill backgrounds (Amaterasu, Nine-Tails, Kamui) are never clipped
        clean_s = (sbox[0] + 10, sbox[1] + 10, sbox[2] - 10, sbox[3] - 10)
        save_crop(im, clean_s, os.path.join(OUT_SKILLS, f"{cid}_{s_key}.png"), max_size=(400, 400))
    print(f"Extracted {cid} -> portrait {portrait_im.size}, 4 skills, avatar 160x160")

print("Done extracting all assets!")
