# Contact sheet per captured site: its viewport frames in reading order, 4 across at 1/3 size, frame numbers marked.
import sys, os, glob, json
from PIL import Image, ImageDraw
root = sys.argv[1]
for d in sorted(sys.argv[2:]):
    fs = sorted(glob.glob(os.path.join(root, d, 'f*.jpg')))
    if not fs: continue
    w, h = 484, 192
    cols = 4; rows = (len(fs) + cols - 1) // cols
    S = Image.new('RGB', (cols * w + (cols - 1) * 4, rows * h + (rows - 1) * 4), (255, 0, 255))
    for i, f in enumerate(fs):
        im = Image.open(f).convert('RGB').resize((w, h), Image.LANCZOS)
        dr = ImageDraw.Draw(im); dr.rectangle([0, 0, 34, 14], fill=(255, 0, 255)); dr.text((3, 1), os.path.basename(f)[1:3], fill=(255, 255, 255))
        S.paste(im, ((i % cols) * (w + 4), (i // cols) * (h + 4)))
    S.save(os.path.join(root, d, 'sheet.jpg'), quality=80)
    print(d, len(fs), S.size)
