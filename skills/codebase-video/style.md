# Style: the dam reference

The reference is a 1080×1920, 60 fps, 140 s vertical video with voice-over: how a concrete dam stays standing. Everything below was read from its frames (1 per second) and its transcript.

## Structure

The video is a chain of **break → fix → name** cycles on one world. Each failure is the motive for the next part.

| Time (s) | Beat | Narration, shortened | World |
| --- | --- | --- | --- |
| 0–4 | the thing | "Pour a thick, straight concrete wall across a river, you already have a dam." | wall drops into the riverbed, water rises behind it |
| 4–17 | force, break | "Water doesn't push evenly … at the bottom it shoves with massive force … tips your wall over like a domino." | pressure arrows grow with depth, yellow at the top to red at the bottom; the wall tints red and falls |
| 17–29 | fix, name | "Slope the backside … its own weight pins it down. That's the triangle base." | the new wedge arrives in lime, green weight arrows push down, callout TRIANGLE BASE |
| 29–41 | break | "It sneaks underneath … carving hidden tunnels until the dam collapses." | seepage arrows trace under the dam, the ground washes out, the dam tints red and sinks |
| 41–52 | fix, name | "Dig a trench into bedrock, fill it with concrete … That's the cutoff wall." | lime wall grows down, arrows hit it and stop, callout CUTOFF WALL |
| 52–62 | break | "A week of heavy storms … pours over the top … tearing the sides loose." | camera turns to a 3/4 view, storm clouds, fast-forward icon, water overtops, sides tint red |
| 62–74 | fix, name | "A smooth concrete slide with steel gates … That's the spillway." | lime slide, gates, water runs down safely, green check, callout THE SPILLWAY |
| 74–98 | the fix's cost | "Millions of gallons at 60 miles an hour … a crater eats backward … That's scour." | speed badge 60 MPH, push in on the riverbed, a red vortex digs a crater, full red wash, callout SCOUR |
| 98–108 | rejected fixes | "You might think you can dump boulders or pour thicker concrete … water chews through solid rock." | an inset card plays the naive fix, then a red X; rewind icon back to the main world |
| 108–128 | better fix, name | "Curve the bottom upward like a ski jump … air resistance steals its power … That's the flip bucket." | lime curve, the jet arcs into spray far from the wall, green check, callout FLIP BUCKET |
| 128–140 | payoff | "Next time you see a dam shooting an arc of water, it isn't a show. It's throwing the river away so it can't chew the dam's legs out." | pull out wide, rainbow over the spray |

The first frame is the final, finished world (it serves as the thumbnail), then the video starts building from nothing. The last frame matches it.

## Pacing

- About 440 words in 140 s: 190 wpm, with no pauses longer than a breath. Plan scripts at 150 wpm for the synthesized voice; it reads slower and needs the gaps.
- A cycle runs 10–13 s; the cost beat and the better fix get about 20 s, the longest beats in the video.
- Something in the world changes every 1–2 s. A shot holds still only while a sentence lands.
- Every name line ("That's the X.") is its own sentence of 3–4 words, with the callout on screen for 2 s.

## Camera

- One world, never a cut to a different scene. A side cross-section for mechanics (forces inside things), a 3/4 view when the thing's surface matters; the turn between them is a single camera move.
- Push in for detail (the scour crater), pull out for context (the storm, the payoff). A move takes about 1 s and starts on the sentence that needs it.
- The subject of the current sentence sits in the upper two thirds; the lower third stays calm for the caption.

## Visual grammar

- Flat fills, dark outlines (about 5 px at 1080 wide), a few soft gradients in water and sky. Natural colors for the world.
- **Lime** (`#c8f53c`-like) marks the part just added, the fix, for 1–2 s before it takes its normal color.
- **Red tint** marks the failing part; a full-frame red wash marks the worst moment.
- Arrows are filled shapes with outlines, sized by magnitude, colored by kind: warm (yellow→red) for the force that breaks things, green for the force that holds.
- **Callouts**: bold rounded uppercase, yellow with a dark outline, slightly rotated, popping in on the name word. Only named concepts get one.
- Badges: green check for "works", red X for "rejected", a yellow speech-bubble badge for a measured number (60 MPH), yellow ▶▶ / ◀◀ for time skips and returns.
- Inset card (rounded square, top left) for a hypothetical or rejected alternative, so the main world stays true.

## Captions

One chunk at a time, centered, in the lower third (about 72–85 % down): white bold rounded sans with a dark outline and soft shadow, no punctuation. A chunk is one word, or a short function word leaning on the next ("a domino", "the river", "with massive"). Each pops in on its word.

## Choreography

Easing comes from `src/Timing.ts` (Emil Kowalski's curves):

- `Easing.emilOut`, cubic-bezier(0.23, 1, 0.32, 1): anything entering or reacting (labels, cards, arrows growing, caption pops). Snappy start, soft landing.
- `Easing.emilInOut`, cubic-bezier(0.77, 0, 0.175, 1): anything moving from one place to another, the camera above all.
- `Easing.drawer`, cubic-bezier(0.32, 0.72, 0, 1): sliding panels and long travels.
- `Easing.outBack`: a small overshoot for callouts and stamps, only for moments that should feel like a stamp.
- `window(t, start, duration, easing)` turns time into 0..1 progress; `spring` for physical settles.

Entrances take 0.15–0.4 s, camera moves 0.9–1.4 s. Start a change on its cue word, not before: the voice leads, the picture answers. Exits are faster than entrances.

## For code

| Dam | Code world |
| --- | --- |
| dam, spillway, gates | modules, functions, services as buildings or machines |
| water | requests, events, frames, rows: small identical things that move |
| water pressure | load, queue length, latency, memory |
| seepage under the dam | a path the design forgot (a retry loop, an unbounded buffer) |
| the named fix | the function or pattern, with its identifier and `file:line` in a dark code pill beside the part |
