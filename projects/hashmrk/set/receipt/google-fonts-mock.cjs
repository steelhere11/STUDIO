/**
 * NEXT_FONT_GOOGLE_MOCKED_RESPONSES for the receipt set (CommonJS: Next's process require()s it).
 *
 * The web app loads four families with next/font/google, which downloads them from Google Fonts when a route
 * compiles: JetBrains Mono (the money font, root layout) and the dead-link page's three (Bricolage Grotesque,
 * Instrument Sans, Spline Sans Mono; the receipt page imports that page for a bad token, so they compile too). On the
 * set nothing leaves the machine: Next reads this module instead, a plain map from the exact Google CSS URL it builds
 * to the CSS Google would return (Turbopack needs the exact keys: a Proxy or a pattern is read as "url not found"),
 * and that CSS points at the product's own copies of the same Google fonts, which the set's stub serves
 * (stub.ts, /__set/fonts/<path under the flag-manager checkout>):
 *
 * - JetBrains Mono: apps/native/assets/fonts (the files the native app ships). Google serves one variable file
 *   (wght 100..800); these are its 400/500/600 instances. The receipt sets its figures at 400.
 * - The dead-link faces: node_modules/@expo-google-fonts/* (the native app's font packages, Google's files).
 *
 * The URLs are what next/font builds (get-google-fonts-url + get-font-axes in next/dist/compiled/@next/font, for the
 * calls in apps/web/src/app/layout.tsx and src/components/dead-link/dead-link-fonts.ts). If the app changes a call,
 * Next stops with «url not found» / «Missing mocked response for URL: …», which names the URL to add here.
 */
const base = process.env.RECEIPT_SET_FONTS || 'http://127.0.0.1:8791/__set/fonts';

const G = 'https://fonts.googleapis.com/css2?family=';
const EXPO = 'node_modules/@expo-google-fonts';

/** Google CSS URL -> [family, weight, file under the flag-manager checkout][]. */
const FAMILIES = {
  [`${G}JetBrains+Mono:wght@100..800&display=swap`]: [
    ['JetBrains Mono', 400, 'apps/native/assets/fonts/JetBrainsMono-Regular.ttf'],
    ['JetBrains Mono', 500, 'apps/native/assets/fonts/JetBrainsMono-Medium.ttf'],
    ['JetBrains Mono', 600, 'apps/native/assets/fonts/JetBrainsMono-SemiBold.ttf'],
  ],
  [`${G}Bricolage+Grotesque:wght@800&display=swap`]: [
    ['Bricolage Grotesque', 800, `${EXPO}/bricolage-grotesque/800ExtraBold/BricolageGrotesque_800ExtraBold.ttf`],
  ],
  [`${G}Instrument+Sans:wght@400;600&display=swap`]: [
    ['Instrument Sans', 400, `${EXPO}/instrument-sans/400Regular/InstrumentSans_400Regular.ttf`],
    ['Instrument Sans', 600, `${EXPO}/instrument-sans/600SemiBold/InstrumentSans_600SemiBold.ttf`],
  ],
  [`${G}Spline+Sans+Mono:wght@400&display=swap`]: [
    ['Spline Sans Mono', 400, `${EXPO}/spline-sans-mono/400Regular/SplineSansMono_400Regular.ttf`],
  ],
};

const css = (faces) =>
  faces
    .map(
      ([family, weight, file]) => `/* latin */
@font-face {
  font-family: '${family}';
  font-style: normal;
  font-weight: ${weight};
  font-display: swap;
  src: url(${base}/${file}) format('truetype');
}
`,
    )
    .join('');

module.exports = Object.fromEntries(Object.entries(FAMILIES).map(([url, faces]) => [url, css(faces)]));
/** The files the stub may serve (stub.ts reads this list; nothing else under the checkout is reachable). */
Object.defineProperty(module.exports, '__files', {
  value: Object.values(FAMILIES).flatMap((faces) => faces.map(([, , file]) => file)),
  enumerable: false,
});
