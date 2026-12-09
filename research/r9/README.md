# Round 9 research: how app sites show their app (9 Dec 2026)

The owner after round 8: «I do not want to change many things … clean up and improve the tour section … the best way to do
all is through research and collecting data. So awwwards, mobbin, case study pages, most popular/trending pages, most
popular apps and looking at their websites».

- `sites.txt`: the 50 sites of the main pass (plus 5 sports-media sites: Sleeper, Apple Sports, FotMob, OneFootball,
  theScore); `aw-*` are autumn 2026 Awwwards app winners (listings read by fetch: the site itself refused the connection).
- `capture.mjs`: a page at 1453 × 576 in plain headless Chromium (default user agent, no stealth: a site that refuses it
  is recorded as refused), a viewport screenshot every 430 px, and what the DOM says (videos and their lengths, sticky
  sections in tall parents = pinned tours, canvases, animation players, h1/h2, fonts). `node capture.mjs OUT id url …`;
  run 4 lanes side by side (~20 min for 50 sites on 4 vCPU). `serve.mjs` is the static server the page checks use.
- `sheet.py`: one contact sheet per site; `thumbs.py`: report thumbnails from the analysis.
- `brief.md`: the 20 questions each site was read with (four review passes over the sheets and ~300 frames).
- `analysis.json`: the 48 analysed sites (pattern, device, legibility at 1453 × 576, fits, words per chapter, figure,
  standout, weakness, best frames). The screenshots are not in git (~200 MB); recapture with the commands above.

The report («Klubu round 9 research», the owner's private page, slug `25237deb-b82e-4e65-b78b-b337c1f07c65`) and a copy
in flag-manager `claude/landing-media` `.planning/design/brand-lab/landing-media/research-r9/`. Its findings are in
`docs/lessons.md` («What the best app sites do»).

Not reachable: Revolut, Mercado Pago, Whoop (Cloudflare refused the headless browser), lapa.ninja and land-book
(Cloudflare), Mobbin (needs an account), Cash App below its hero (lazy), Apple Invites / Apple Sports (404 at the URLs
tried), Matchball (502).
