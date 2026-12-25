"""Pack the winter character sheets into the existing 256 px Phaser/Three atlases.

Requires Pillow, NumPy and SciPy. The input is the approved transparent art
under ../source/tonzong-outfits-v2, in wardrobe order. No drawing or mirroring.
"""
from pathlib import Path
import argparse
from statistics import median

import numpy as np
from PIL import Image
from scipy import ndimage


ROOT = Path(__file__).resolve().parents[1]
ART = ROOT.parent / 'source' / 'tonzong-outfits-v2'
OUT = ROOT / 'public' / 'assets' / 'tonzong-outfits-v2'
NAMES = ('lantern', 'reindeer', 'scholar', 'ribbon')
SIZE, FOOT = 256, 238


def read_sheet(name, rows, cols=4):
    """Locate actual silhouettes so uneven gutters never cut a boot or an antler."""
    rgba = np.asarray(Image.open(ART / (name + '.png')).convert('RGBA'))
    alpha = rgba[:, :, 3]
    labels, _ = ndimage.label(alpha >= 90, np.ones((3, 3)))
    areas = np.bincount(labels.ravel())
    slots = {}
    for label, (ys, xs) in enumerate(ndimage.find_objects(labels), 1):
        if areas[label] < alpha.size / (rows * cols) * .04:
            continue
        col = int(cols * (xs.start + xs.stop) / (2 * alpha.shape[1]))
        row = int(rows * (ys.start + ys.stop) / (2 * alpha.shape[0]))
        if (row, col) in slots:
            raise ValueError(f'{name}: multiple silhouettes at {row}, {col}')
        if min(ys.start, xs.start, alpha.shape[0] - ys.stop, alpha.shape[1] - xs.stop) < 2:
            raise ValueError(f'{name}: clipped silhouette at {row}, {col}')
        y = slice(ys.start - 2, ys.stop + 2)
        x = slice(xs.start - 2, xs.stop + 2)
        pixels = rgba[y, x].copy()
        outline = ndimage.binary_dilation(labels[y, x] == label, iterations=2)
        pixels[~outline | (pixels[:, :, 3] < 12)] = 0
        slots[row, col] = Image.fromarray(pixels)
    if len(slots) != rows * cols:
        raise ValueError(f'{name}: expected {rows * cols} poses, got {len(slots)}')
    return [[slots[r, c] for c in range(cols)] for r in range(rows)]


def bounds(image):
    return image.getchannel('A').point(lambda a: 255 if a >= 90 else 0).getbbox()


def strip(poses, height, reference=None, seated=False):
    # Use the same scale throughout a strip, including bent knees and landings.
    ref = reference or poses
    scale = height / median(p.height - 4 for p in ref)
    if len(ref) == 1:
        # Resampling a fine outline can add or lose one alpha pixel. Calibrate
        # against the planted pose once, then reuse its scale for the whole row.
        anchor = ref[0]
        for delta in (0, -1, 1, -2, 2):
            target = round(anchor.height * scale) + delta
            size = (round(anchor.width * target / anchor.height), target)
            _, top, _, sole = bounds(anchor.resize(size, Image.Resampling.LANCZOS))
            if sole - top == height:
                scale = target / anchor.height
                break
    frames = []
    for part in poses:
        pose = part.resize((round(part.width * scale), round(part.height * scale)), Image.Resampling.LANCZOS)
        left, top, right, sole = bounds(pose)
        # Anchor the upper body rather than a swinging lantern or kicked-out
        # skate. A seated pose is centered on the two dangling boots.
        alpha = np.asarray(pose.getchannel('A'))
        if seated:
            band = alpha[sole-14:sole]
        else:
            band = alpha[round(top + .24 * (sole-top)):round(top + .45 * (sole-top))]
        midpoint = np.median(np.nonzero(band >= 128)[1]) + .5
        offset = round(SIZE/2 - midpoint)
        if min(left + offset, SIZE - right - offset, FOOT - sole + top) < 5:
            raise ValueError('Insufficient padding around a pose')
        cell = Image.new('RGBA', (SIZE, SIZE))
        cell.alpha_composite(pose, (offset, FOOT - sole))
        frames.append(cell)
    return frames


def build(index):
    name = NAMES[index]

    def sheet(part, rows, cols=4):
        # The scholar replaces slot 2. Keep the retired numbered art intact.
        source = f'{name}/{part}' if name == 'scholar' else f'{part}{index}'
        return read_sheet(source, rows, cols)

    walk = sheet('walk', 4)
    front = sheet('front', 1)[0]
    rest = sheet('rest', 4)
    wave, cocoa, _, social_back = sheet('social', 4)
    skating = sheet('skate', 3, 6)
    run, away, jumps = sheet('actions', 3)
    # The explorer and scholar have dedicated alternating rear steps and runs.
    rear = sheet('back', 2) if name in ('lantern', 'scholar') else None
    idles = [strip(row, 200, row[:1]) for row in rest]
    # Gait begins with frame 1 (planted) and alternates contacts at 0, 2.
    walks = [strip(front, 200, front[1:2])]
    for direction in range(1, 4):
        if direction == 1 and rear:
            walks.append(strip(rear[0], 200, rear[0][1::2]))
        else:
            steps = walk[direction]
            walks.append(strip([steps[1], steps[0], steps[3], steps[2]], 200, steps[:1]))
    if name == 'scholar':
        # The generic rear idle has the scarf on the opposite shoulder and no
        # snowflakes. Both rear cycles include two matching, planted poses.
        standing = strip(social_back[1::2], 200)
        idles[1] = [walks[1][1], *standing, walks[1][3]]
    rear_run = strip(rear[1] if rear else away, 208)
    return {
        'walk': walks,
        'idle': idles,
        'wave': [strip(wave, 200)],
        'cocoa': [strip(cocoa, 196, seated=True)],
        'skate': [strip(row, 218, [row[0], row[-1]]) for row in skating],
        'actions': [strip(run, 208), rear_run, strip(jumps, 208, run + away)]
    }


def write_character(folder, parts):
    folder.mkdir(parents=True, exist_ok=True)
    for name, rows in parts.items():
        atlas = Image.new('RGBA', (SIZE * len(rows[0]), SIZE * len(rows)))
        for r, row in enumerate(rows):
            for c, frame in enumerate(row):
                left, top, right, sole = bounds(frame)
                assert sole == FOOT and min(left, SIZE - right, top) >= 5
                atlas.alpha_composite(frame, (c * SIZE, r * SIZE))
        atlas.save(folder / (name + '.webp'), quality=89, method=6)
    # Equal portrait canvases prevent object-fit:contain from making wider
    # costumes look shorter than the others on narrow wardrobe cards.
    front = parts['idle'][0][0]
    front.crop((46, 34, 210, 242)).save(folder / 'portrait.webp', quality=96, method=6)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, default=OUT)
    parser.add_argument('--only', choices=NAMES, help='Rebuild just this outfit')
    parser.add_argument('--review', type=Path, help='Export a selection of poses for a contact sheet')
    args = parser.parse_args()
    if args.review:
        args.review.mkdir(parents=True, exist_ok=True)
    for i, name in enumerate(NAMES):
        if args.only and args.only != name:
            continue
        parts = build(i)
        write_character(args.out / name, parts)
        if args.review:
            selected = [parts['idle'][0][0], parts['walk'][1][0], parts['walk'][2][2],
                        parts['wave'][0][2], parts['cocoa'][0][2], parts['skate'][2][3],
                        parts['actions'][0][0], parts['actions'][2][0]]
            for j, frame in enumerate(selected):
                frame.save(args.review / f'{i}-{j}.png')
        print(name, sum(p.stat().st_size for p in (args.out / name).glob('*.webp')), 'bytes')


if __name__ == '__main__':
    main()
