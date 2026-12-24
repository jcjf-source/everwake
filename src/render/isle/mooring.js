import * as THREE from '../../vendor/three.module.min.js';

const ROUND = 6, ALONG = 16;

/** The two lines that hold the ship: `posts` are the cleats on the quay, `ship.ties` the places on her they are made
 * fast to. She moves with the sea and the lines go slack and tight with her. */
export function makeMooring(posts) {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: 0xa1825e, side: THREE.DoubleSide });
  const a = new THREE.Vector3(), b = new THREE.Vector3(), along = new THREE.Vector3(), p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();
  const lines = posts.map((post) => {
    const geometry = new THREE.CylinderGeometry(.021, .021, 1, ROUND, ALONG, true);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    group.add(mesh);
    return { post, mesh, foot: null, shape: geometry.attributes.position.clone(), at: geometry.attributes.position };
  });
  return {
    group,
    tie(ship) { lines.forEach((line, i) => { line.foot = new THREE.Vector3(...ship.ties[i]); }); },
    /** `out`: how much of each line has been thrown to the quay, 0 to 1. */
    move(boat, out = 1) {
      group.visible = out > 0;
      if (!group.visible) return;
      for (const { post, foot, shape, at } of lines) {
        a.copy(foot).applyMatrix4(boat.matrixWorld);
        b.fromArray(post);
        b.y += .172;
        b.lerpVectors(a, b, out);
        const sag = .144 * a.distanceTo(b);
        turn.setFromUnitVectors(up, along.subVectors(b, a).normalize());
        for (let j = 0; j < at.count; j++) {
          const k = .5 + shape.getY(j);
          p.set(shape.getX(j), 0, shape.getZ(j)).applyQuaternion(turn).addScaledVector(a, 1 - k).addScaledVector(b, k);
          at.setXYZ(j, p.x, p.y - sag * 4 * k * (1 - k), p.z);
        }
        at.needsUpdate = true;
      }
    },
  };
}
