# Sanctuary art

The opening menu and the sanctuary share [the original painting](../../assets/sanctuary/sanctuary.webp).
The [transparent props](../../assets/sanctuary/clearing.webp) form a single 1774 × 887 WebP atlas.
The game loads that file once and crops each item by its own view box in
[`sanctuaryScene.js`](../../src/render/sanctuaryScene.js). The same crops appear in the Workbench.

The base image is 1920 × 1072, centred and cropped to the 1600 × 1000 scene.
To place a carving at an image point `(x, y)`, use `(800 + (x - 960) * 1000 / 1072, y * 1000 / 1072)`.
The stone's facet determines the skew and scale. The unlit recess and the glowing inlay use the same
tapered path. Keep the central light within the painted sun's inner rim.

## Prop sheet

The built-in image generation tool used the original painting as a reference and produced an
RGBA PNG. The WebP uses the original dimensions and alpha channel, encoded at quality 0.93.
If the composition changes, update `TOOL_LAYERS` and `BUILDINGS` to fit the new bounds.
The scene positions are measured at each object's bottom centre.

### Generation prompt

```text
Use case: stylized-concept
Asset type: one production game sprite atlas with true transparency, horizontal 2:1 aspect ratio.
Create a clean transparent sheet of EIGHT tightly composed, separate little painted still lifes, for layering into the existing Everwake sanctuary. Use the supplied image solely as the reference for the PAINT STYLE, perspective, lighting, and exposure. No scene behind the cutouts. Each one should look like it was already painted into this exact dusk clearing by its original artist, viewed from the same standing eye level, looking down very slightly. Deliberate broad facets of light and shadow, soft brushwork and fine edges, muted charcoal-blue shadows, dark weathered wood, warm firelight low on one side, soft blue-grey dusk skylight from top left. Understated, legible at small size without outlines. Objects have rich dark midtones, no line art or stickers.
Layout exactly four equally spaced columns and two equally spaced rows. Every cell has transparent padding on all four sides, no touching neighbouring cells, centre each group within its cell. No labels, no UI, no frames, no filled background, no floor, no distant scenery. Keep all eight cutouts whole.
TOP ROW from left to right:
1. A LOW LONG rustic timber raised herb bed, tufts of leafy silver-green herbs with a few tiny white flowers and two small timber stakes, framed in dark oak. Horizontal, three-quarter frontal view.
2. A mason's small stockpile of hewn grey stone blocks and short split logs, two uneven courses of stone, a little moss, warmer light on the left. Horizontal, three-quarter frontal view.
3. A scribe's open old ledger with cream pages angled just above horizontal, red ribbon, ink pot and a single upright grey-white feather, as if resting on an existing table. No desk or table. NO readable text.
4. A small primitive flat raft of five lashed weathered logs lying on the ground, in perspective, rope lashings, no sail and no water.
BOTTOM ROW from left to right:
1. A hanging oval coil of thick tan climbing rope with a short fraying end, in shadow.
2. A single warm little lit bronze and glass camping lantern with a wire handle above, the shape of the light on the tent in the reference. No pole.
3. A travelling herbalist's weathered dark leather breathing mask with straps and sage green fabric filter, hung over a low brown satchel on the ground, no figure.
4. Two old mountain climbing ice picks with weathered wooden handles and small dull iron pick heads, bundled together, almost vertical, leaning very slightly to the right.
This is a single coherent sprite sheet. Preserve genuine alpha around each item and in gaps. No other objects, no cast shadows outside the base, no text, no border, no checkerboard.
```
