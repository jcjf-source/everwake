/**
 * Build the Sanctuary model with just Node. Run from the repository root.
 * Uses the game's coordinate definitions and the permanent upgrade ranks.
 */
import { landscape } from './ground.mjs';
import { halls } from './timber.mjs';
import { sanctuary } from './abbey.mjs';
import { grove } from './grove.mjs';
import { projects } from './projects.mjs';
import { wanderer } from './keeper.mjs';
import { bake, writeModel } from './bake.mjs';

const target = new URL('../../assets/sanctuary/cairn.glb.gz', import.meta.url);
landscape();
halls();
sanctuary();
grove();
wanderer();
projects();
writeModel(target, bake(process.argv.includes('--quick') ? 8 : 56));
