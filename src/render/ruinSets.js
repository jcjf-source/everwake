/**
 * The two sets of sculpted ruins (tools/blender/bake_ruins.py: rough ashlar blocks under lichen; a cloister's carved
 * limestone and ivy), each the pieces that play each part of a ruin: `site`, what stands in a ruin's own hex; `keep`,
 * in a great ruin's; `wall` and `low`, a length of wall, standing or tumbled, in a hex of its ring; `column`, at a
 * corner of the ring. One ruin is all of one set (figurePlace.js `ruinSet`); figureModels.js builds them. A piece is baked in hex sizes
 * (MODEL_SCALE 1), its front to +z. (tools/blender/build_models.py RUIN_PIECES lists the same keys: keep the two in step.)
 */
export const RUIN_SETS = Object.freeze({
  ashlar: Object.freeze({
    site: Object.freeze(['ruinsAshlarArch', 'ruinsAshlarStairs', 'ruinsAshlarCorner']),
    keep: Object.freeze(['ruinsAshlarTower', 'ruinsAshlarKeep', 'ruinsAshlarCastle', 'ruinsAshlarGatehouse']),
    wall: Object.freeze(['ruinsAshlarWall', 'ruinsAshlarArchWall']),
    low: Object.freeze(['ruinsAshlarRubble', 'ruinsAshlarFallen']),
    column: Object.freeze(['ruinsAshlarPillar']),
  }),
  cloister: Object.freeze({
    site: Object.freeze(['ruinsCloisterArch', 'ruinsCloisterAltar', 'ruinsCloisterCrypt']),
    keep: Object.freeze(['ruinsCloisterBellTower', 'ruinsCloisterGatehouse', 'ruinsCloisterRotunda', 'ruinsCloisterChapel']),
    wall: Object.freeze(['ruinsCloisterRoseWall', 'ruinsCloisterArcade', 'ruinsCloisterIvyArch']),
    low: Object.freeze(['ruinsCloisterPinnacle']),
    column: Object.freeze(['ruinsCloisterPier']),
  }),
});
