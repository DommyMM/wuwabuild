# Build Expansion

The panel that opens under a build row on `/builds`, `/profile/[uid]` and `/leaderboards/[characterId]`.
Data flow and row state are in `leaderboards.md`.

## Header

`BuildExpandedEchoPanels` renders one line over the echo tiles: the character and level at the left, the forte
levels in the middle on `/builds` only, and at the right the upload date, a hairline, then owner, UID and region.
The date leads the right cluster because the middle is taken on `/builds`, so a centred date would sit in a
different place on each route. It uses the profile card's treatment (Ropa, uppercase, dim label, brighter
`<time>`) and stays inline, since a second line or row would change the expansion's height.

## Simulation row

`BuildSimulationSection` renders one horizontal row of equal-width controls under the card, capped to
`--scrollport` so it centres on screen inside a wide row. The surface's action comes first, then the
bench disclosures: move breakdown, substat upgrades, leaderboard rank, stat comparison, theoretical
bench. Any number can be open, panels stack below the row in button order, and an open button holds the
accent border.

Keep it a horizontal row. A centred vertical stack put roughly 290px of buttons into a 1440px-wide
surface in the profile's featured region.

The first control is the surface's action: leaderboards render `View in Profile`
(`/profile/{uid}?buildId=&board=`), the profile renders `Open in Editor`. Same slot, same style, no icon,
because in the card action bar an icon sat between icon buttons and the board picker and matched neither.
Only a build with no profile to reach (redacted UID) opens in the editor from a leaderboard.

The section needs parent row context: `weaponId`, `track` and `damage`.

## Substat summary row

`getSummaryRowClasses(pillCount, host)` in `constants.ts`, rendered by `BuildExpanded`,
`SubstatSummaryRow` and the blueprint in `BuildOptimalityPanel`.

One line, never wrapped. It sits inside the profile card's capture area, and a wrapped RV pill reads as a
second row of stats. It is centred and nowrap so a row slightly wider than its frame spills evenly into
the side padding, and it tightens (compact: `px-2 gap-1.5`, same text size) only where even the spill
would not do.

Measured with the Ropa Sans metrics the row inherits from the body, calibrated to a production card
within 2%: stat pills 75-95px, RV pill about 120px. The profile `card` (1,440px frame) never tightens
since 14 pills is 1,411px at worst. The leaderboard `expansion` (shell content 1,224px, box 1,320px)
holds 12 pills, lets 13 spill into the 48px padding, and goes compact only at 14, where normal would run
past the narrowest table at 1,288px. The blueprint row uses the expansion ladder under both hosts, since
the bench does not know its host and the narrower rule is safe in both.

Never measure this row in Plus Jakarta. Only `BuildSimulationSection` sets that face, and the pill rows
sit outside it.

## Move breakdown

`BuildMoveBreakdown.tsx` with parts in `components/leaderboards/moveBreakdown/`. One surface: header
line, rotation, a "Considered as" legend and the abilities table. `parseMovesPayload` in `lib/lb.ts`
normalizes the payload for both the client fetch and the home prefetch, so a missing array renders as
nothing instead of throwing. `lb/docs/move-breakdown-ui.md` is canonical for the response shape.

### Header

One line: at the left the eyebrow of what follows ("Rotation" or "Healing"), at the right "Damage" in
Gowun 30px. The build row above already carries the score, so this is a figure beside the rotation rather
than a banner over it.

It says Damage because it is. The engine sends an Energy Regen term only when a build is below its ER
target, 3 of the 72 top builds, so everywhere else damage and Score are the same number. Rows flagged
`modifier: true` turn it into "Damage × … = Score" in payload order, the result keeping "Score" because
that is the number in the board's column. The backend applies modifiers in sequence against the running
score: Energy Regen is a `×` term labelled from `modifierInfo` and never parsed from the name, set, echo
and bonus modifiers sum into one "Bonus score" term, and Energy Regen after it wraps what precedes it in
parentheses.

### Bonus score

Every additive modifier reads as one thing on every character, so a healer's set weight and Anna's damage
for Aemeath look alike. It is one slot after the dashed divider (a plus glyph with a teal arc), one teal
ribbon segment and one header term. The hover card and the line under "Considered as" list the sources,
and the card gives each one's percentage of the build's own damage or healing. A source shows the game's icon and name, read off the build: a set bonus needs five pieces and an echo
bonus the main slot, so the build settles both and the payload's own name is only a fallback. The slot has
no row to open, so a click does nothing. The Theoretical bench shows the same term with its sources on hover.

### Rotation

`RotationStrip.tsx` shows the rotation as a guide writes it, over the rotation as damage.

`buildRotation` in `moveBreakdown/model.ts` sorts every row's `casts` by `index`. Back-to-back casts of
one row under one `shortName` share a slot with a ×n badge, and status rows (`skillTab: status`) sit after
a dashed divider, one slot each. A slot is the character's skill-tab icon on a dark disc (`skillIcons`,
where `inherent` uses `inherent-1` and `tune-break` is the weapon-type Tune Break icon) with the scored
type as a short arc on its underside and a Ropa caption. A status slot is the element icon in a dashed
ring with the same arc, while echo, set, weapon and mixed get neutral glyphs.

Under the captions runs one 12px ribbon in the same order, one segment per cast sized by its damage
(`buildRibbon` and `layoutRibbon`: 2px gaps, a 2px floor so no cast disappears, edges snapped to whole
pixels so every segment renders the same height), then status damage, then the bonus score, with penalties
hatched over the end. Status damage and the bonus each start after a 6px break, the ribbon's version of
the strip's divider, because neither is a move and a cast gap would place it after the last one.

The strip and the ribbon are two axes on purpose: equal columns keep every cast legible, proportional
segments keep the weights honest, and the hover link joins them.

### Hover link

Hovering a slot, a segment or a table row puts the same 1px white ring on the disc and on every segment of
every run of that ability, gives the row the ring too (inset on a closed row, the frame of an open card)
and shows a readout in the hover card's shell: Damage, Share, Per move, Moves {range} of {n}. A move is
one button press in the rotation, and status damage has no move number. The readout renders on
`document.body`, because the profile card stage keeps a transform and a clip-path (`globals.css`) that
anchor and crop any fixed box inside it.

Every lit run joins one hairline tree. A drop leaves from just under each caption, each caption measured
since one runs a single line and another two, onto one rail above the ribbon, and a stem leaves the rail
onto the centre of each lit segment, so a ×3 slot shows three teeth. The rail spans the leftmost vertical
to the rightmost, because a rail per run on one height fused wherever two runs overlapped and left a hole
wherever one ended beside the next. Slot and segment pair by order, since both axes run in cast order.
`layoutLeaders` fixes the stems on segment centres and moves only the drops: onto a stem within 10px, and
away from any other run's vertical closer than 8px, because a few pixels of jog read as a kink or as the
wrong link.

Clicking a slot opens its row, and the fold if the row lives there, then scrolls the minimum distance to
show the card under the sticky nav, nothing if it is already in view. Open only, never toggle, so a double
click cannot close a row the reader cannot see. The strip is never pinned.

### Density

Captions hide below 56px per column, and discs shrink below 44px and 32px. Below 56px, back-to-back casts
under 1% each merge into one "{n} moves" slot. With 12 or more abilities, two or more sub-1% abilities fold
into "{n} smaller abilities, {x}% combined" (`foldedKeys`, which the strip's click uses to open the fold).

### Considered as

The legend: one chip per scored move type from `typeTotals`, the same aggregation the home record card
draws, with its share. The wording is the game's own ("considered as Resonance Skill DMG").

Each chip carries the type's glyph in white as the game draws it:

- the DMG Bonus stat icon for Basic Attack, Heavy Attack, Resonance Skill and Resonance Liberation, which
  is the icon the build row's pills use, so a share and the stat it lives on read as one thing
- the kit button for Intro, Outro, Forte Circuit and Tune Break
- the element icon for a negative status
- a swatch for echo and coordinated damage, which have no glyph

The type colour tints the chip's frame, never the glyph or the text.

Hovering a chip previews a type and clicking pins it. A row matches when it declares or scores as that type.

### Abilities

Sorted by damage: tab disc with the type arc, name with a secondary line, moves, bar on a faint track,
share, damage. Section eyebrows carry no counts, since the badges and position lines already say them where
they mean something. The bar lane flexes and the name column caps near 22rem, so the move count sits beside
the name and extra width goes to the bars.

The secondary line is "{Tab} → {Type}" only when a scored type is not native to the tab, for example Normal
Attack natively deals Basic and Heavy Attack and a Resonance Skill deals Resonance Skill, otherwise the type
alone with its legend label. A negative status reads as one line, "Negative Status · No Crit or DMG Bonus",
since a status is always both. Other rows get the tag as a pill in the game's title case: "No Crit or DMG
Bonus", "No Crit" or "No DMG Bonus" from `noCrit` and `bypassDmgBonus`, on Tune Break, a Tune Rupture
(which reads as its type rather than a negative status and may still crit) and conversions such as Lucy's
Data Crash.

The whole row is the `aria-expanded` toggle. Open, a row lifts out as a card and its bar splits by hit
instead of by type. The hit rows beneath carry name ×count, per-event MV, share and damage and no bar of
their own, and a hit row and its piece light together. A row without children shows "{MV} MV". "Scales with
{stat}" appears only when it differs from the stat carrying most of the damage. The last line is "Moves
9-10, 14-16 of 18", or "Dealt alongside the rotation" for status rows, which have no move numbers and no
place in the order.

Under that line the rotation's casts run as one track with this row's casts lit, in the card's text column
and ending on the damage figures' edge. It has no gaps, so unlit casts fuse into one grey line and
back-to-back casts of the row read as one span. The track holds casts only, because with status damage on
it "Move 23 of 23" sat mid-track, and a status row has no track since it is not in the cast order. It keeps
the card's own inset and scale rather than the strip's coordinates: pinned under the ribbon's segments it
bled off the card's left edge and stopped short on the right, and flush against the bottom border it read
as part of the frame.

### Emphasis, motion and layout

Emphasis has two channels. Hovering or focusing marks the linked pieces without dimming anything else,
because hover happens dozens of times per visit and whole-panel dimming flickered as the pointer walked the
table. Previewing or pinning a type dims everything that does not score as it.

Every share in the panel has one denominator, move damage before score modifiers, stated in a note only when
modifiers exist, since without them it equals the share of score. Table bars scale to the largest ability
and the Share column beside each bar prints the figure. Never use a true-scale lane in the table, which
compressed every row below the top two into slivers.

Healing boards have no cast order. The header reads "Healing", under it a profile of the window's sources in
the heal colour, then a "Heal sources" table with each source's per-event formula and count, and no chips.

Narrow layout is a container query on the panel's own width, under 40rem, not a viewport breakpoint. The
rotation drops and "Abilities | Rotation" toggles swap the table for a vertical cast list. Every current
host renders the expansion at table or card design width, so a phone scrolls to the full panel like the rest
of the expansion and the narrow layout applies wherever the panel box itself is narrow.

On first open the icons rise in cast order, then the ribbon and the table bars grow together, under a second
in all. The `mb-rise`, `mb-grow` and `mb-fade` classes in `globals.css` come off when the sequence ends so a
resize never replays it. Rows open in 180ms and close in 140ms, and reduced motion removes all of it.

Type colours live in `lib/moveBreakdown.ts` and are shared with the home hero's profile bar. The kit types
sit in one OKLCH lightness band so no ribbon segment reads heavier than its neighbours, checked with the
dataviz palette validator, and Tune Break and Resonance Skill were lifted into it after their segments read
thinner beside Liberation. The band still sits below the validator's normal-vision floor and owes a palette
pass: Heavy Attack beside Intro, Liberation beside Tune Break, Echo beside Resonance Skill, and Intro
against Liberation under deuteranopia.

## Substat upgrades

`BuildRerolls.tsx` with the model in `lib/rerolls.ts`. Which echoes are worth a transducer reroll, which lines
to redraw on each, and which stats to keep, one band per echo. `lb/docs/rerolls.md` is canonical for the
transducer rule and the response shape.

A result replaces the line it lands on, so each gain is net of what that line was worth, and a stat the echo
already holds on another line never appears.

### Model

A way to roll is one of the endpoint's shapes: the lines redrawn together on one echo, the rest locked, and so
the cost of a roll. An echo's band takes its way with the most mean gain per transducer, counting every line
the roll redraws, and keeps the echo's other ways for the hover card.

A target is one stat the way can land, from its lowest gaining roll to the top roll: the gain and the rank at
each end, and the transducers spent on average until a roll lands it at a gaining roll, its cost a roll over
the chance. On a way of several lines a target's gains and ranks are the stat landing with the other lines
landing nothing, so they are a floor.

Only what is worth a transducer is kept:

- A target averages at most 100 transducers (`TRANSDUCER_LIMIT`), the line past which a reroll is not
  recommended, and its best roll gains at least 0.2% of Score (`STAT_FLOOR`)
- An echo averages at least 1% of Score per 100 transducers. When its best way lists no target the next way is
  tried, since a way can average well on results too rare to list
- An echo short of five lines fills its next one by tuning, which spends no transducer and cannot be
  cancelled, so it costs 0 and skips both limits
- With nothing to show the panel says no upgrade averages under 100 transducers

### Layout

One framed table the full width of the row, a band per echo. The build row above prints the current Score
and rank, so the panel shows changes only.

The left side follows the game's modification screen: the echo, the lines to reroll, an arrow, the stats to
keep. The game asks "Keep these new stats?" after every roll, and a target is the answer, so Confirm when one
lands at its roll or higher. Three figure columns follow: % gain, Rank and Avg. transducers. The reroll
column holds to its content, so every arrow sits right after its lines. Spare width goes to the echo name
first, since it alone can wrap, and what is left spreads across the other columns rather than opening one gap
before the figures.

- Bands with an empty line to tune come first, then the rest by mean gain per transducer. That figure prints
  under the echo name as a share of Score, so the order explains itself without a column
- Gains print as shares of Score. Top Scores run from 23k on healing boards to 12M, so one Score gain reads as
  nothing on one board and everything on another
- Avg. transducers is the table's cost, since it counts both the chance and the 1 to 3 transducers a roll.
  Chance beside it said the same thing twice, so a roll's own chance lives in the card
- The name holds one line between 144 and 360px and ends in an ellipsis where the table lacks room, with the
  full name on hover. A scrolling name showed a fragment at rest, one that scrolled only on hover hid the name
  until then, and a two-line name sat against the top of a row built for one
- The frame scrolls rather than clips, so long translations never hide a column. While it scrolls the echo
  column pins, the far edge fades while more sits past it, and the pinned edge casts a shadow once columns
  pass under it
- A way redraws one to four lines and locks the rest: 3 transducers a roll for one line, 2 for two, 1 for
  three or four. A way of several lines prints them as the tile does, icon and roll joined by a plus, since
  three names overflow
- Keep names single stats from their lowest gaining roll, "8.6%+". A stat that gains alone is enough to
  confirm and whatever lands beside it only adds, and on the listed ways nearly every result that gains holds
  one. Later targets take "or" in the arrow's slot, since they land from the same roll
- Rank runs from the rank at the lowest gaining roll to the rank at the top roll, "#5–#2", so a rank only the
  higher rolls reach shows without a roll suffix. A climb is green and an unchanged rank prints quietly
- Hovering a band outlines its echo tile, through `data-reroll-echo` on the band and `group/expanded` on the
  shell both sit in, so no state is shared
- The line and the target share one grammar, icon, name and roll, so the left side reads as one sentence.
  Name and roll are one face on one baseline and differ only in colour
- The reroll cell opens a card on why these lines: the lock in the game's words, the cost of a roll and the
  mean gain per transducer, then the echo's other ways with theirs
- Every target opens a card listing every roll of the stat, even where all score alike. Its subtitle names the
  lines and the echo. It opens with the lock and the cost of a roll, and a way of several lines adds that the
  gains count the other lines landing nothing. Then a row per roll: the roll beside its tile tier swatch, its
  own chance, the transducers until it or higher lands, the Score gain with its share, and the rank. A roll that
  does not gain stays listed, dimmed, and an average past the limit prints quietly
- Keep and Avg. transducers carry their definitions in header tooltips
- Rows are a fixed height and spanning cells hold their content to the first row, so a band keeps one rhythm
  whether it has one target or three

### Workbench

`RerollWorkbench.tsx`, opened from the strip above the table. The table answers what is worth a transducer, the
workbench prices a reroll the reader sets up by hand, one echo at a time.

- The strip prints the build's useful lines and one button per echo with its own count. A line is useful by
  its stat, never its roll, and lb decides it (`lb/docs/rerolls.md`, Line worth)
- A button opens the workbench under the strip and outlines its tile on hover like a band does. An echo short
  of five lines takes no transducer, so its button is disabled
- It opens on the echo's listed upgrade when the table has one, rerolling the lines that way rerolls with its
  first target wanted. Otherwise every line that is not useful is rerolled and nothing is wanted
- The left side lists the substats as the game does: icon, full stat name, roll at the right. Each line has
  one control, Reroll into, the editor's stat select. Keep leaves the line locked, Any stat rerolls it, and a
  stat names what to land with the gain it would bring beside it. No line carries a lock of its own
- A wanted stat opens its rolls under the line as the tiles draw a roll, tier colour on a dark chip. The roll
  picked is the lowest that counts, rolls under it dim, and the picked chip takes the gold wash
- A reroll keeps and redraws at least one line each. The last kept line's select is disabled, and with every
  line kept the readout asks for a line. Keeping a line drops a want that names its stat
- Every choice is one cached request to lb's target endpoint. The last priced state stays on screen, dimmed,
  while the next loads
- With a stat wanted the readout repeats the table's three figures, % gain, Rank and Avg. transducers, then
  `RerollWithinChart.tsx` and the rolls to make in order
- The chart is the chance the reroll has landed within a spend, a step for every roll bought, out to 120
  transducers on every target so two targets compare by eye. The 25, 50 and 100 budgets are labelled on the
  curve, the average is marked where its label clears them, and a pointer or the arrow keys read any spend.
  The curve is the gold the stat comparison draws the build in, on the same neutral chrome
- With nothing wanted the readout lists what a rerolled line can land that gains, strongest first: the span
  of its gain as a bar on one scale and the chance a roll lands it. A row sets that stat as the want
- A kept line that is not useful prints what keeping it passes on. Keep is the reader's override, so it is
  priced and never hidden

Dropped from the workbench:

- A lock icon per line with gold outlines on kept lines: read as bolted on, and the lock is implied by Keep
- A Worth column beside each line: a second percentage next to the roll read as ambiguous
- Short stat names: the row has the room for the full name

Forms tried and dropped, so do not bring them back:

- Results as columns: four header rows before the first figure, and it scrolled sideways
- A table with Redraw, Cost and Lands columns: the line and its target sat far apart with a number between
- A flat list under a "Now" row: read as plain and empty
- Five columns under the echo tiles: 230px truncated the names, forced two lines per target, repeated an
  echo with two lines, and position alone never said which echo a panel was about
- A ranked list opening into one cell per roll: four figures in each of 32 cells in six roll-tier colours
- A Cost per 1% column: 1% is an arbitrary upgrade, so the price named no result a player could aim for

### Colour

Everything is neutral except the gain, on the green ramp (`statusRampColor`) scaled to the strongest target
on the build, and an improved rank at the ramp's top. Roll-tier colours appear only as the swatch beside each
roll in the card, since the low tiers' browns read as muddy text when they coloured the figure.

Once loaded, the payload's Score is the figure the other panels print (`scoreBaseDamage`), because the
endpoint recomputes it rather than reading the stored row.

## Reference benchmark

`BuildOptimalityPanel.tsx` shows three independent optimized loadouts: Standard (`low_roll`, 16 of 25 usable
lines at median rolls, about the live median DPS build), Optimal (`standardized`, every usable line at median
rolls, a top 0.3% build) and Ceiling (every line at max rolls). Each card prints the reference's
`usefulLines`, because a healer can use only 15 lines and its Standard spends 10, and references stored
before the field fall back to 25/25/16. Standard is selected by default so the headline ratio reads against a
typical build.

Selecting a tier changes its layout, main stats, sets, final statline, active `scoreModifiers` and full echo
blueprint together. `scoreModifiers` are already included in the reference score, so the UI lists them as an
explanation and never adds them client-side.

Standard's unused lines hold filler stats the board cannot score, DEF% first, so every echo shows five lines,
because empty slots read as a bug to players. The reference's `substats` names only the useful stats, which
is the highlight set, so filler renders dimmed and stays out of the tally row. There is no note explaining
it, since dimmed DEF% lines read as unused on sight.

The tally carries an RV pill computed exactly like the build row's: the character's preferred substats
present in the reference, rolls × mean roll quality. Non-selected pills dim as they do in the row. It does
not restate the tier, because RV is lines × roll quality, the two axes that separate the tiers, so a build's
RV reads directly against Standard, Optimal and Ceiling. The loadout's shape sits on one unboxed line above
the stat sheet: layout, ER target, score modifiers, set chips at the far end. ER is red below target where
scaling costs score, green at or above where surplus costs nothing.

Measurement is one track, not three. `BenchmarkTrack` runs 0 to `max(build, ceiling)`, the fill is the build,
and each tier is a tick on that same ruler. Every tick overhangs the track so all three read over the fill and
the empty track, and the selected one is longer and gold. The tier cards below are a selector in ascending
order so card N sits under tick N.

Never give each tier its own meter. Dividing by each tier's own damage and clamping at 100% drew two identical
full bars for a build that cleared the two lower tiers, so the graphic carried less the better the build got.
The ratio is text instead: each card prints the build's share of that tier beside the tier's score, so all
three read at once and each sits next to the number it divides by. Scores print in full rather than compact,
because tiers and builds sit within a few percent of each other.

Three colour channels stay separate: gold is the selected tier (card chrome and its tick), white is the build
(fill and score), teal marks a ratio at or above 100%. Falling short of a reference is neutral, never
`STATUS_NEGATIVE_COLOR`, since every build is under the ceiling by definition.

## Stat comparison

`BuildStatDistribution.tsx` is an interactive radar showing where a build sits against its board on eight
axes. It is the whole section, with no numeric table beside it, because a polygon cannot be read back to a
value and the interaction carries the figures instead.

- It keys on the board, not the build. The endpoint takes no build id, so every row of a board shares one
  payload and one edge-cache entry, and the build's own percentile is interpolated client-side from the
  quantile ladder (`interpolatePercentile` in `lib/lb.ts`). The `useKeyedResource` key is therefore
  `character:weapon:track`, unlike the other three sections.
- Radius is percentile, not value. Centre is p1 and rim is p99, so all eight axes are comparable and the
  median lands on the 50% ring by construction. Flat stats vary about ±10% across a board, so a raw or
  ratio-to-mean radius would render every build as a circle.
- The chart carries one series, not two. Brand accent `#a69662` and its hover step `#bfad7d` measure ΔE 7.7
  for normal vision, under the 15 floor, so no two members of the brand palette can read as two
  distinguishable polygons. The cohort is the field instead (percentile rings, a shaded middle half, a dashed
  median) and the build is the only coloured shape on it.
- API order is the winding order, and that is the point. `calc.DeriveBoardRadarStats` emits axes by their
  role on this board: crit pair, the flat the board actually scales on, its element, the bonus it scales
  with, ER, then the flats it does not care about. Clock positions carry fixed meaning even though the stats
  at them change per board, so 3 o'clock is always the stat the build is built around, the upper left is
  always the dead weight, and a reader who opens many boards learns the geography once. The expected
  silhouette follows: five strong axes running 12 o'clock round to 6, ER stepping down at 7:30, and a notch
  at 9 and 10:30. One lobe, one dent, so a dent at 3 o'clock is instantly diagnosable as under-built on the
  board's own scaling stat.
- A no-spread axis sits on the median ring, not at the centre. With zero variance every build carries the
  same value, so this one is the median. Pinning it at radius 0 draws "no data" as bottom-1%, a different
  claim. The vertex and label take the neutral tone and the readout says so outright.

Never sort axes by stat key or by the build's own values. `AXIS_ORDER` looked like it bought stability, but on
an HP-scaling board it pushed the scaling stat down beside DEF and pulled the unused ATK up between the crits
and the element, turning one clean lobe into a sawtooth. The API order is already deterministic per board,
derived from the board's stored display columns, so two builds on the same board always wind identically,
which is the only comparison this section makes. Sorting by the build's own values turns every build into the
same monotone spiral and deletes the silhouette's information entirely.

The grid is a web, not concentric circles. On a percentile radius both are equally correct, but the web shares
its geometry with the data polygon, so a vertex reads against the ring segment beside it rather than against a
curve the shape never follows. The middle-half band is a real even-odd annulus (outer ring 0.75, inner ring
0.25, `fillRule="evenodd"`), never a 0.75 disc with a surface-coloured 0.25 disc punched out of it, which
breaks on any background that is not `--color-background-secondary`.

### Labels

Standing is never printed as a raw percentile. `formatStanding` says `top 4%` or `bottom 15%`, not `96th` or
`15th`. An ordinal percentile asks the reader to know what a percentile is and then invert it before it means
anything, and mid-range values like "52nd" communicate nothing. The pivot is the median, counting down from
the top above it and up from the bottom below it, and both readings are literally true at every value, so the
phrasing only picks the more useful half. It also matches the words the cohort selector already uses.

`getLBStatLabel` is the join key for everything. It is the canonical label and the key `Stats.json` is indexed
by, so one call resolves the tooltip's translated name (`statTranslations`) and its icon (`statIcons`).

Rim labels are derived from that localized name, never tabulated. `axisShortLabel` runs a ladder and stops at
the first step that fits, 8 Latin glyphs or 5 CJK since CJK is full-width, and the steps are documented at the
function. Never add a per-language label table: over the shipped `Stats.json` all 170 cells land within budget
with none blank, and a new language is covered the day its translations land.

The rim deliberately carries no stat icons. It is the one element already constrained by crowding, and an
icon-only rim trades a readable word for eight glyphs a reader has to recall. The tooltip shows one icon,
where there is room and where it reinforces rather than competes.

### Interaction

Hovering or tapping any wedge, not just the vertex dot, makes that axis active. One opaque chip anchored to
the live vertex carries all three figures (value, standing, and the cohort value being measured against),
clamped inside the box so it never overflows the row. Its two swatches are the chart's own marks: filled dot
for the vertex, dashed rule for the median ring. There is deliberately no standing caption under the chart,
since it could only repeat what the chip already says.

Sweeping between spokes slides rather than teleports. The chip lives inside a full-size `absolute inset-0`
mover, so a percentage `translate` resolves against the chart's own box, which keeps positioning on
`transform` (compositor-only, no layout) and works at any responsive width without measuring anything.
Movement is ease-in-out at 200ms, enter and exit are opacity plus `scale(0.95)` on ease-out, 150ms in and
100ms out, all under `motion-reduce:transition-none`.

`axisState` is a single `{ index, open }` rather than an active index plus a mirror of its last value. The
chip must outlive `open` by one exit animation, and carrying both in one state makes that the same fact
instead of derived state an effect has to chase, which the `react-hooks/set-state-in-effect` rule rejects.

The chip is `aria-hidden` and its content lags the live axis by that exit, and a live region must already
exist in the tree to announce into, so a permanently mounted `sr-only` paragraph carries the current axis. The
chart has exactly one focus stop, where arrow keys step axes and resume from where the reader left off, Home
and End jump, and Escape clears, rather than one tab stop per wedge.

### Cohorts

Labels are parallel by design (`All builds`, `Top 10%`, `Top 1%`) so the control reads as one series of
narrowing fields. The component renders whatever cohorts the payload carries and never assumes a count, which
is what lets the backend add one without a coordinated release. `top1` only clears the backend's 25-row
publish floor on boards of 2,500 or more deduped builds, so most boards show two options and `COHORT_LABELS`
has one unused entry.

Boards below the publish floor return no cohorts at all, and the section says so instead of drawing a shape
from a handful of builds.
