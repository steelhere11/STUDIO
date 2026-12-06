/**
 * NEXT_FONT_GOOGLE_MOCKED_RESPONSES for the receipt set (CommonJS: Next's process require()s it).
 *
 * The web app's root layout loads JetBrains Mono (the money font) with next/font/google, which downloads it from Google
 * Fonts when the route compiles. On the set nothing leaves the machine: Next reads this module instead (a map from the
 * Google CSS URL to the CSS it would have returned), and the CSS points at the product's own JetBrains Mono files
 * (flag-manager apps/native/assets/fonts, the same family the native app ships), served by the set's stub
 * (stub.ts, /__set/fonts/<file>). Turbopack fetches those URLs like it would fetch fonts.gstatic.com.
 *
 * Google serves one variable file (wght 100..800); the native app ships three static weights. The receipt sets its
 * figures at 400 (and nothing above 600), so the static faces draw the same glyphs.
 */
const base = process.env.RECEIPT_SET_FONTS || 'http://127.0.0.1:8791/__set/fonts';

const FACES = [
  [400, 'JetBrainsMono-Regular.ttf'],
  [500, 'JetBrainsMono-Medium.ttf'],
  [600, 'JetBrainsMono-SemiBold.ttf'],
];

const jetbrainsMono = FACES.map(
  ([weight, file]) => `/* latin */
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: ${weight};
  font-display: swap;
  src: url(${base}/${file}) format('truetype');
}
`,
).join('');

// Any URL Next builds for JetBrains Mono (the axes and display are in the query); any other family is not on the set
// (undefined: Next stops with «Missing mocked response for URL», which names it).
module.exports = new Proxy(
  {},
  {
    get(_, url) {
      return typeof url === 'string' && url.includes('family=JetBrains+Mono') ? jetbrainsMono : undefined;
    },
  },
);
