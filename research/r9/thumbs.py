# One or two reference frames per site for the report (726 × 288 WebP), from the analysis JSON's best frames.
import sys, json, os
from PIL import Image
src, root, out = sys.argv[1], sys.argv[2], sys.argv[3]
for r in json.load(open(src)):
    for k, f in enumerate((r.get('frames') or [])[:2]):
        p = os.path.join(root, r['id'], 'f%02d.jpg' % f)
        if not os.path.exists(p): continue
        Image.open(p).convert('RGB').resize((726, 288), Image.LANCZOS).save(os.path.join(out, '%s-%d.webp' % (r['id'], k)), quality=80)
print('ok')
