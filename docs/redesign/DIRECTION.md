# Dominion visual direction: the admiralty chart

Yoon's brief: keep the current UI layout and every control working exactly as it does now, but make the
visuals look polished and hand-made, not "AI generated". Light, white background (Yoon's earlier choice).
Keep the 3D globe and its behaviour. Landing keeps entrance and scroll animations.

## Thesis

Dominion looks like a printed nautical chart that a war council has spread on the table: white chart
paper, engraved black ink, buff-tinted land, sounding-blue water, and chart magenta (the colour real charts
use for notices and lights) for whatever needs the player's attention now. It refuses the default AI web-app
look: soft rounded cards, pill buttons, glassy blurred panels, big drop shadows, gradient washes,
cream-plus-serif, indigo accents, eyebrow labels, emoji or generic icon tiles.

## Own world (tokens live in src/client/styles/base.css; use the variables, do not invent new colours)

- Paper `--paper` white, `--paper-2` chart margin grey-white for rails and quiet fills, `--paper-3`.
- Ink `--ink` near black, `--ink-2`, `--ink-3` (still 4.5:1 on white).
- Land `--land` buff, `--land-2` deeper ochre, `--land-ink` for text on buff.
- Water `--shoal` shallow tint, `--sea` sounding blue (links, friendly, sea), `--sea-2` deep, `--sea-wash`.
- `--magenta` chart magenta: selection, focus ring, the active order, "now". Never decoration. `--magenta-wash`.
- `--oxblood` wax seal, failure, danger (`--oxblood-wash`). `--verdigris` success / protected (`--verdigris-wash`).
- Rules `--rule`, `--rule-2`.
- Type: `--sans` Archivo (variable weight AND width: use `font-stretch` 85-115% for character: condensed
  for dense data and tags, slightly expanded for buttons and small caps labels). `--serif` Bodoni Moda
  (variable optical size): only for display headings on landing/manual/chronicle and for sea names on the
  map, like an engraved chart title. Product surfaces (the game screen) use Archivo only.
  No monospace anywhere: timers and counts use Archivo with `font-variant-numeric: tabular-nums`.
- Shape: square printed corners. `--r-lg` 4px, `--r-md` 3px, `--r-sm` 2px. No pills (999px radius) except
  true circles (dots, the seal, unit badges).
- Depth: the **neatline** (class `.neatline` or `.card.deckle`): 1px ink border, 3px paper gap, 1px ink inner
  rule, like the frame around a chart inset. Floating things over the map may use `--lift` (an offset soft
  shadow). No glass/backdrop blur, no zero-offset glows, no gradients used as decoration.
- The **graduated strip** (`.graduated`): alternating ink/paper bars like the latitude scale on a chart edge.
  Use sparingly as a signature: e.g. the map frame, a section divider on the landing page, the progress bar.
- Icons: the hand-drawn set in components/Art.tsx (one 1.6 stroke, round caps). Extend it, never emoji or
  unicode glyphs.

## Rules for every agent

- Visual and front-end only. Do not touch src/shared, src/server, src/edge, supabase/, test/, the database,
  Supabase, accounts, saved games or localStorage key names. Do not change game logic, API calls, props, state,
  routes, keyboard shortcuts or what any control does. Copy stays as is unless it is purely decorative.
- Keep every existing class name that the TSX uses (other code and tests may rely on it). You may add classes
  and change markup inside your own files only when needed for the look, keeping behaviour identical.
- Stay inside the files you own (listed in your brief). If something outside them must change, say so in your
  final report instead of editing it.
- Ban list: eyebrow/kicker labels above headings, gradient text, glass/blur, one-sided coloured bars on rounded
  boxes, hard offset "neobrutalist" shadows, pill buttons, emoji, monospace costume, identical fade-up on every
  element, purple/indigo.
- Contrast: body text 4.5:1 minimum. Keep focus-visible rings (magenta). Respect prefers-reduced-motion.
- Motion in the product: 150-250ms state transitions only. Landing keeps its orchestrated entrance and
  scroll reveals, but make them feel authored (e.g. lines drawn like ink, not everything fading up).
- Verify by building `npm run build:demo` and screenshotting with Playwright
  (`node /home/user/shots/capture.mjs <dist-demo dir> <out dir>`, it runs the offline demo, no real data).
  Look at the screenshots yourself before you finish.
