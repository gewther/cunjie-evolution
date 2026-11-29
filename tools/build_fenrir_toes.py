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


# Three projected toe surfaces of the planted foot, from near to far.
PLANTED_PLATES = (
    ((58, 235, 69, 247), (64, 247), -6),
    ((47, 238, 59, 252), (50, 251), -8),
    ((38, 244, 50, 254), (40, 253), -10),
)


def planted_pose(source, load):
    """Move the visible surfaces while keeping the original contact silhouette."""
    pose = source.copy()
    for (left, top, right, bottom), pivot, angle in PLANTED_PLATES:
        mask = Image.new('L', source.size)
        ImageDraw.Draw(mask).ellipse((left, top, right, bottom), fill=230)
        mask = mask.filter(ImageFilter.GaussianBlur(.9))
        rotated = source.rotate(angle * load, Image.Resampling.BICUBIC, center=pivot)
        mask = ImageChops.multiply(mask, rotated.getchannel('A'))
        pose.paste(rotated, mask=mask)
    # The red collar translates down its chrome rod. Restrict the blend
    # to the piston bore, leaving both armor plates and the axle fixed.
    piston = Image.new('L', source.size)
    ImageDraw.Draw(piston).polygon(((111, 165), (118, 165), (118, 184), (111, 185)), fill=255)
    shifted = source.transform(source.size, Image.Transform.AFFINE,
                               (1, 0, 0, 0, 1, -4 * load), Image.Resampling.BICUBIC)
    pose.paste(shifted, mask=piston.filter(ImageFilter.GaussianBlur(.7)))
    pose.putalpha(source.getchannel('A'))
    return pose


def build():
    atlas = Image.open(SOURCE).convert('RGBA')
    source = atlas.crop((0, 0, 160, 256))
    base = source.copy()
    masks = []
    for points, _, _ in TOES:
        mask = Image.new('L', source.size)
        ImageDraw.Draw(mask).polygon(points, fill=255)
        masks.append(mask.filter(ImageFilter.GaussianBlur(.48)))
    union = ImageChops.lighter(ImageChops.lighter(*masks[:2]), masks[2])
    base.putalpha(ImageChops.multiply(source.getchannel('A'), ImageChops.invert(union)))
    sheet = Image.new('RGBA', (source.width * 9, source.height * 4))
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
    for row in range(1, 4):
        y = (row - 1) * source.height
        planted = atlas.crop((160, y, 320, y + source.height))
        for frame in range(9):
            pose = planted if not frame else planted_pose(planted, frame / 8)
            assert pose.getchannel('A').tobytes() == planted.getchannel('A').tobytes()
            sheet.paste(pose, (frame * source.width, row * source.height))
    sheet.save(OUTPUT, lossless=True, method=6)


if __name__ == '__main__':
    build()
