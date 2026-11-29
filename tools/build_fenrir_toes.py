"""Bake rigid distal toe articulation from the original Fenrir lift frame."""
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'dist-release/game/assets/fenrir/fenrir-motion-v3.png'
OUTPUT = ROOT / 'assets/fenrir/fenrir-toes-lift.webp'
# Each polygon includes only the distal plate. The gold proximal hinge stays on
# the original sole. Feathering is confined to the source cut, never the outline.
TOES = (
    (((7, 230), (10, 219), (16, 211), (21, 212), (27, 218), (21, 224), (15, 230)), (21, 216), 11),
    (((17, 240), (17, 230), (23, 221), (29, 219), (33, 223), (29, 230), (24, 236)), (29, 224), 8),
    (((27, 249), (27, 238), (32, 230), (38, 229), (45, 232), (43, 238), (34, 248)), (37, 234), 5),
)


def build():
    source = Image.open(SOURCE).convert('RGBA').crop((0, 0, 160, 256))
    base = source.copy()
    masks = []
    for points, _, _ in TOES:
        mask = Image.new('L', source.size)
        ImageDraw.Draw(mask).polygon(points, fill=255)
        masks.append(mask.filter(ImageFilter.GaussianBlur(.48)))
    union = ImageChops.lighter(ImageChops.lighter(*masks[:2]), masks[2])
    base.putalpha(ImageChops.multiply(source.getchannel('A'), ImageChops.invert(union)))
    sheet = Image.new('RGBA', (source.width * 9, source.height))
    for frame in range(9):
        if frame == 0:
            pose = source
        else:
            pose = base.copy()
            for mask, (_, pivot, angle) in zip(masks, TOES):
                layer = source.copy()
                layer.putalpha(ImageChops.multiply(mask, source.getchannel('A')))
                pose.alpha_composite(layer.rotate(angle * frame / 8, Image.Resampling.BICUBIC, center=pivot))
        sheet.paste(pose, (frame * source.width, 0))
    sheet.save(OUTPUT, lossless=True, method=6)


if __name__ == '__main__':
    build()
