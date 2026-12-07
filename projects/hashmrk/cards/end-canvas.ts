/**
 * The HASHMRK end card drawn on a canvas: the same layout as end.html (which
 * `npm run card` renders to the PNGs the finals use), for the hosted studio,
 * where no page can be screenshotted: the card follows the Card tab's words
 * live. Browser only; nothing runs at import.
 */
const FONTS: [string, string][] = [
  ['ArchivoXCBI', 'projects/hashmrk/brand/Archivo-ExtraCondensedBlackItalic.ttf'],
  ['ArchivoSE', 'projects/hashmrk/brand/Archivo-SemiExpandedBold.ttf'],
];
let ready: Promise<{ img: HTMLImageElement; aspect: number }> | null = null;

function load(asset: (path: string) => string): Promise<{ img: HTMLImageElement; aspect: number }> {
  ready ??= (async () => {
    await Promise.all(
      FONTS.map(async ([family, path]) => {
        const f = new FontFace(family, `url(${asset(path)})`);
        await f.load();
        document.fonts.add(f);
      }),
    );
    // The lockup's SVG has a viewBox and no size: its aspect comes from the viewBox.
    const svg = await (await fetch(asset('projects/hashmrk/brand/lockup.svg'))).text();
    const vb = /viewBox="([^"]+)"/.exec(svg)?.[1].split(/[\s,]+/).map(Number) ?? [0, 0, 1058.59, 142];
    const img = new Image();
    img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    await img.decode();
    return { img, aspect: vb[2] / vb[3] };
  })();
  return ready;
}

/** The card at width × height, transparent around it (end.html's sizes are in vmin). */
export async function drawEndCard(width: number, height: number, query: Record<string, string>, asset: (path: string) => string): Promise<HTMLCanvasElement> {
  const { img: lockup, aspect } = await load(asset);
  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const g = cv.getContext('2d')!;
  const vmin = Math.min(width, height) / 100;
  const lockupH = 5.4 * vmin;
  const lockupW = lockupH * aspect;
  const lineSize = 4.6 * vmin;
  const urlSize = 1.9 * vmin;
  const gap = 2.6 * vmin;
  const line = (query.line ?? '').toUpperCase();
  const url = (query.url ?? '').toUpperCase();
  const urlBox = url ? gap + 2.2 * vmin + urlSize * 1.2 : 0;
  const blockH = lockupH + gap + lineSize + urlBox;
  let y = (height - blockH) / 2 - vmin;
  g.drawImage(lockup, (width - lockupW) / 2, y, lockupW, lockupH);
  y += lockupH + gap;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const text = (s: string, font: string, size: number, spacing: number, color: string, mid: number) => {
    g.font = `${size}px ${font}`;
    (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing * size}px`;
    g.fillStyle = color;
    // CSS letter-spacing trails the last letter too, which nudges a centred line left by half of it.
    g.fillText(s, width / 2 - (spacing * size) / 2, mid);
  };
  text(line, 'ArchivoXCBI', lineSize, 0.012, '#fafafa', y + lineSize / 2);
  if (url) text(url, 'ArchivoSE', urlSize, 0.18, '#8d8d94', y + lineSize + gap + 2.2 * vmin + (urlSize * 1.2) / 2);
  return cv;
}
