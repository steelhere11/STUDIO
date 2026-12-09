# Corpus analysis brief

I'm researching how websites present an app in a "tour" / product-showcase section (the part of a landing page that
walks through the app's screens, chapter by chapter or feature by feature). It's for a sports-club app's landing page
(coaches and families; Spanish, Mexico). The owner's laptop browser is 1453 × 576 px, so that size matters.

Each folder `corpus/<id>/` (under /tmp/claude-0/s/931984001767/scratchpad/r9/) holds:
- `meta.json`: url, HTTP status, and DOM metrics: `videos` (size, autoplay, loop, duration), `sticky` (sticky elements
  whose parent is taller than 1.5 viewports = scroll-pinned sections), `canvases`, `lottie`, h1 and h2 texts, fonts.
- `f00.jpg`, `f01.jpg`, …: viewport screenshots at 1453 × 576, scrolled 430 px each (so consecutive frames overlap).
- `sheet.jpg`: all frames tiled 4 across, frame numbers in magenta. Look at it first, then open single frames for detail.

For each site return one JSON object with these fields (estimate where needed, never invent what isn't visible):
- `id`, `url`, `loaded` (bool), `blocked_note` (if it didn't load: what the frames show)
- `showcase_present` (bool)
- `pattern`: list, most prominent first, from: sticky-scroll (device pinned while screens/text change with scroll),
  autoplay-tabs, click-tabs, carousel, stacked-alternating (text + screenshot sections down the page), bento-grid
  (cards holding UI pieces), video, hero-only, other
- `device`: phone mockup / laptop-or-browser frame / raw UI (no device) / cropped UI fragments in cards / photo of a
  real device in hand / illustration / none
- `device_height_pct`: the app picture's height as a % of the 576 px viewport, in the showcase
- `ui_legible`: yes / partly / no (can you read the app's own text at this size?)
- `chapters`: how many features/chapters the showcase walks through
- `copy_per_chapter`: rough words of headline + body per chapter
- `figure`: does the copy beside the UI carry a big number or stat? (bool + the example)
- `background`: light / dark / brand colour / gradient / photo / mixed
- `motion_evidence`: what moves (from DOM metrics, and from what changes between overlapping frames)
- `fits_laptop`: does one showcase chapter fit in the 576 px viewport? yes / partly / no
- `schedule_visual`: if the page shows a calendar, week, schedule, fixtures or an event list: how (layout, metaphor,
  what is highlighted, how days are drawn); else null
- `product_video`: any product video: framing (device / UI only / people), autoplay or controls, length; else null
- `people_photos` (bool): photos of real people/teams in or around the showcase
- `standout`: the single best idea in its showcase, concretely (what a designer could reuse)
- `weakness`: its main weakness, concretely
- `best_frames`: up to 3 frame numbers that best show the showcase

Return a JSON array (one object per site), then five bullet observations across your sites.
