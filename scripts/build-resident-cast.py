"""Pack the four resident model sheets as three-direction WebP walk atlases.

The input sheets are from imagegen, with four characters across and the front,
right and back poses down. Each output frame uses a fixed scale and planted foot.
"""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

GROUPS = {
    'elves': ('elf-0', 'elf-1', 'elf-3', 'elf-5'),
    'cookies': ('ginger-0', 'ginger-1', 'ginger-7', 'ginger-8'),
    'town': ('ginger-11', 'ginger-13', 'girl-0', 'girl-2'),
    'winter': ('girl-3', 'skater-0', 'reindeer-1', 'reindeer-5'),
}
SIZE, FOOT = 160, 149
YY, XX = np.mgrid[:SIZE, :SIZE].astype(np.float32)

def sprite_cells(source):
    rgba = np.array(Image.open(source).convert('RGBA'))
    h, w = rgba.shape[:2]
    labels, _ = ndi.label(rgba[:, :, 3] > 130, np.ones((3, 3)))
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    items = ndi.find_objects(labels)
    cells = {}
    for label in np.argsort(sizes)[-12:]:
        if sizes[label] < w * h * .012:
            raise ValueError(f'Missing sprite in {source}')
        y, x = items[label - 1]
        row = min(2, int(3 * (y.start + y.stop) / 2 / h))
        col = min(3, int(4 * (x.start + x.stop) / 2 / w))
        if (row, col) in cells:
            raise ValueError(f'Overlapping sprite slots in {source}')
        y = slice(max(0,y.start-4), min(h,y.stop+4))
        x = slice(max(0,x.start-4), min(w,x.stop+4))
        part = rgba[y, x].copy()
        edge = ndi.binary_dilation(labels[y, x] == label, iterations=3)
        part[:, :, 3] = np.where(edge & (part[:, :, 3] >= 16), part[:, :, 3], 0)
        part[part[:, :, 3] == 0] = 0
        cells[row, col] = Image.fromarray(part)
    return cells

def ground(image, scale):
    w, h = image.size
    image = image.resize((round(w * scale), round(h * scale)), Image.Resampling.LANCZOS)
    a = np.array(image)[:, :, 3]
    y, x = np.where(a > 135)
    foot = int(y.max()) + 1
    leg = x[y >= foot-21]
    center = int((leg.min()+leg.max())/2)
    dx = min(SIZE-image.width-4, max(4, SIZE//2-center))
    result = Image.new('RGBA', (SIZE, SIZE))
    result.alpha_composite(image, (dx,FOOT-foot))
    return result

def walk(image, view):
    rgba = np.array(image).astype(np.float32) / 255
    a = rgba[:, :, 3]
    rgba[:, :, :3] *= a[..., None]
    yy, xx = np.where(a > .55)
    h = FOOT - yy.min()
    weight = np.clip((YY - (FOOT-h*.25)) / (h*.24),0,1) ** 1.05
    leg = xx[yy > FOOT - 12]
    middle = (leg.min()+leg.max())*.5
    sides = np.tanh((XX-middle)/3.8)
    for phase in (1,.25,-1,-.25):
        stride = sides * phase
        lift = np.clip(stride,0,1)
        shift = stride * (5 if view == 1 else 2.8)
        sy = YY + weight * lift * 4
        sx = XX - weight * shift
        data = np.stack([ndi.map_coordinates(rgba[:, :, j],[sy,sx],order=1) for j in range(4)],2)
        data[:,:,:3] /= np.maximum(.001,data[:,:,3:])
        yield Image.fromarray(np.uint8(np.clip(data,0,1)*255),'RGBA')

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for group in GROUPS: parser.add_argument('--'+group,required=True,type=Path)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--review',type=Path)
    opts=parser.parse_args()
    opts.output.mkdir(parents=True,exist_ok=True)
    preview=Image.new('RGBA',(SIZE*8,SIZE*2),'#f2e7d5')
    for g,(group,names) in enumerate(GROUPS.items()):
        cells=sprite_cells(getattr(opts,group))
        atlas=Image.new('RGBA',(SIZE*5,SIZE*12))
        for i, name in enumerate(names):
            art=[cells[v,i] for v in (0,2,1)] # renderer rows: front/back/right
            scale=min(135/max(im.height for im in art),136/max(im.width for im in art))
            for v, pose in enumerate(art):
                idle=ground(pose,scale)
                if v==0:
                    p=idle.resize((128,128),Image.Resampling.LANCZOS)
                    p.save(opts.output/f'{name}.webp',quality=87,method=6)
                    x,y=(g%2*4+i)*SIZE,g//2*SIZE
                    preview.alpha_composite(idle,(x,y))
                for k, frame in enumerate([idle,*walk(idle,v)]):
                    atlas.alpha_composite(frame,(k*SIZE,(i*3+v)*SIZE))
        atlas.save(opts.output/f'{group}.webp',quality=89,method=6,alpha_quality=100)
    if opts.review: preview.convert('RGB').save(opts.review,quality=81,method=6)

if __name__=='__main__': main()
