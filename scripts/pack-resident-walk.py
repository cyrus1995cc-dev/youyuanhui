"""Pack separately drawn resident poses into the game's WebP atlases.

Input: JSON mapping resident IDs to sprite sheets, each with three rows
(front, right, back) and five columns (idle, contact, passing, opposite
contact, opposite passing). Pass --review to inspect even a partial manifest.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

GROUPS = {
    'elves': ('elf-0', 'elf-1', 'elf-3', 'elf-5'),
    'cookies': ('ginger-0', 'ginger-1', 'ginger-7', 'ginger-8'),
    'town': ('ginger-11', 'ginger-13', 'girl-0', 'girl-2'),
    'winter': ('girl-3', 'skater-0', 'reindeer-1', 'reindeer-5'),
}
FRAME, FOOT, TARGET = 160, 149, 135
ROW_ORDER = (0, 2, 1)
ART_SIZE = 88
PAPER = '#f2e7d5'


def read_grid(path):
    pixels = np.asarray(Image.open(path).convert('RGBA'))
    height, width = pixels.shape[:2]
    alpha = pixels[:, :, 3]
    labels, count = ndimage.label(alpha >= 132, np.ones((3, 3)))
    areas = np.bincount(labels.ravel(), minlength=count + 1)
    boxes = ndimage.find_objects(labels)
    slots = {}
    for label, (y, x) in enumerate(boxes, 1):
        if areas[label] < width * height * .0005:
            continue
        if x.stop - x.start > width / 5 or y.stop - y.start > height / 3:
            raise ValueError(f'{path.name}: art crosses pose cells or lacks alpha')
        row = min(2, int(3 * (y.start + y.stop) / (2 * height)))
        col = min(4, int(5 * (x.start + x.stop) / (2 * width)))
        slots.setdefault((row, col), []).append((label, y, x))
    poses = {}
    for row in range(3):
        for col in range(5):
            parts = sorted(slots.get((row, col), []), key=lambda part: -areas[part[0]])
            if not parts or areas[parts[0][0]] < width * height * .004:
                raise ValueError(f'{path.name}: missing pose at row {row + 1}, col {col + 1}')
            # Keep substantial detached details within this pose (tips of props,
            # for example). Isolate the figure from flecks in the empty margins.
            main, main_y, main_x = parts[0]
            parts = [p for p in parts if areas[p[0]] >= areas[main] * .025
                     and p[2].start < main_x.stop + 22 and p[2].stop > main_x.start - 22
                     and p[1].start < main_y.stop + 22 and p[1].stop > main_y.start - 22]
            y = slice(max(0, min(p[1].start for p in parts) - 4),
                      min(height, max(p[1].stop for p in parts) + 4))
            x = slice(max(0, min(p[2].start for p in parts) - 4),
                      min(width, max(p[2].stop for p in parts) + 4))
            crop = pixels[y, x].copy()
            core = labels[y, x] == main
            shape = np.isin(labels[y, x], [p[0] for p in parts])
            crop[~ndimage.binary_dilation(shape, iterations=3)] = 0
            ys, _ = np.where(core)
            top, sole = int(ys.min()), int(ys.max()) + 1
            collar = core[round(top + (sole-top)*.40):round(top + (sole-top)*.60)]
            anchor = float(np.median(np.where(collar)[1])) + .5
            poses[row, col] = Image.fromarray(crop), anchor, sole
    return poses


def pack_character(path):
    poses = read_grid(path)
    # A single scale across all 15 frames preserves the drawn proportions
    # and leaves any illustrated rise and fall of the body intact.
    scale = min((TARGET + 8) / max(im.height for im, _, _ in poses.values()),
                TARGET / np.median([im.height-8 for im, _, _ in poses.values()]),
                74 / max(max(a, im.width-a) for im, a, _ in poses.values()))
    frames = []
    for row in ROW_ORDER:
        for col in range(5):
            im, anchor, sole = poses[row, col]
            size = (round(im.width * scale), round(im.height * scale))
            cutout = im.resize(size, Image.Resampling.LANCZOS)
            x, y = round(FRAME/2 - anchor*size[0]/im.width), FOOT-round(sole*size[1]/im.height)
            if x < 0 or y < 0 or x + size[0] > FRAME or y + size[1] > FRAME:
                raise ValueError(f'{path.name}: pose clips at row {row + 1}, col {col + 1}')
            frame = Image.new('RGBA', (FRAME, FRAME))
            frame.alpha_composite(cutout, (x, y))
            frames.append(frame)
    return frames


def review(frames, folder):
    folder.mkdir(parents=True, exist_ok=True)
    for name, poses in frames.items():
        sheet = Image.new('RGBA', (5*ART_SIZE, 3*ART_SIZE), PAPER)
        for i, im in enumerate(poses):
            sheet.alpha_composite(im.resize((ART_SIZE, ART_SIZE), Image.Resampling.LANCZOS),
                                  (i % 5 * ART_SIZE, i // 5 * ART_SIZE))
        sheet.convert('RGB').save(folder / f'{name}-poses.webp', quality=83)
    if not frames:
        return
    cycle = []
    for col in range(1, 5):
        board = Image.new('RGBA', (8*ART_SIZE, ((len(frames)+7)//8)*(3*ART_SIZE+16)), PAPER)
        labels = ImageDraw.Draw(board)
        for index, (name, poses) in enumerate(frames.items()):
            x, y = index % 8 * ART_SIZE, index // 8 * (3*ART_SIZE + 16)
            for row in range(3):
                board.alpha_composite(poses[row*5+col].resize((ART_SIZE, ART_SIZE), Image.Resampling.LANCZOS),
                                      (x, y + row*ART_SIZE))
            labels.text((x+10, y+3*ART_SIZE), name, fill='#3c2b28')
        cycle.append(board.convert('RGB'))
    cycle[0].save(folder / 'walk-cycle.webp', save_all=True, append_images=cycle[1:],
                  duration=140, loop=0, quality=81)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sources', required=True, type=Path)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--review', type=Path)
    opts = parser.parse_args()
    ids = [name for names in GROUPS.values() for name in names]
    sources = json.loads(opts.sources.read_text(encoding='utf-8-sig'))
    unknown = sources.keys() - set(ids)
    missing = set(ids) - sources.keys()
    if unknown or (opts.output and missing):
        parser.error(f'Unknown residents: {sorted(unknown)}; missing: {sorted(missing)}')
    frames = {name: pack_character(opts.sources.parent / sources[name])
              for name in ids if name in sources}
    if opts.review:
        review(frames, opts.review)
    if opts.output:
        opts.output.mkdir(parents=True, exist_ok=True)
        for group, names in GROUPS.items():
            atlas = Image.new('RGBA', (5*FRAME, 12*FRAME))
            for n, name in enumerate(names):
                poses = frames[name]
                poses[0].resize((128, 128), Image.Resampling.LANCZOS).save(
                    opts.output / f'{name}.webp', quality=87, method=6)
                for i, im in enumerate(poses):
                    atlas.alpha_composite(im, (i % 5 * FRAME, (n*3 + i // 5)*FRAME))
            atlas.save(opts.output / f'{group}.webp', quality=83, method=6, alpha_quality=100)


if __name__ == '__main__':
    main()
