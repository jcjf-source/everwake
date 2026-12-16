# The Cairn

The game serves [the model](../../assets/sanctuary/cairn.glb) as a static asset. These scripts rebuild it with Node from the repository root.

```sh
node tools/cairn/build.mjs
node --test tests/cairn.test.js
npm run check:cairn
```

For an iteration, `node tools/cairn/build.mjs --quick` uses eight skylight views and a single sun direction. It writes to the same asset. Finish with a full build for the 56 skylight and 11 sun samples.

## Editing the scene

- [plan.js](../../src/render/cairn/plan.js) defines the upstream end of the river, its ledges, buildings, finished projects and camera centres. +Y is up. +Z is downstream, towards the default camera. The runtime uses the same coordinates for local lighting, fire, mist, water and previews.
- `clay.mjs` provides indexed geometry, local coordinates and the deterministic random stream. `ground.mjs` and `grove.mjs` form the cliffs and vegetation. `timber.mjs` builds the timber structures. `abbey.mjs` cuts the marks into the monoliths and builds the gate, ring and hearth. `keeper.mjs` gives the Wanderer a seated pose. `projects.mjs` makes the permanent improvements, tools and memorials.
- Keep each optional piece in its own named mesh. The prefix and game id, for example `build:stoneYard`, tell [stage.js](../../src/render/cairn/stage.js) when to draw it and [visit.js](../../src/render/cairn/visit.js) what a tap opens. The six `rune:` groups read the available ranks directly from the upgrade definitions.
- `bake.mjs` projects the fixed architecture into depth maps and records how much sky and sunlight each vertex sees. Optional parts receive that light without leaving a permanent shadow on an empty plot. The fragment shader darkens the ground only under finished projects.

## Asset format

The model uses glTF 2.0 with `KHR_mesh_quantization`. Each node holds one indexed primitive. Positions are signed shorts at 1/2048 metre, padded to eight bytes. `COLOR_0` is the linear pigment. The four bytes of `_BAKE` encode skylight, sunlight, material number and the depth mask of an inscription. The game supplies its own materials and controls visibility from the save. A standalone glTF viewer shows all optional parts together with plain vertex colours.

Open a returned expedition to inspect the result. Drag to look around and tap open space to reset the camera. The six stations are also keyboard accessible. A model preview costs nothing. Selecting **Build** uses the same Workbench action as the painted view.
