/** Carves landmarks off the page's own thread (landmarkStore.js `warmLandmarks`): a key comes in, its geometry goes back. */
import { buildLandmark } from './landmarkModels.js';
import { packGeometry } from './landmarkStore.js';

globalThis.onmessage = ({ data: key }) => {
  const geometry = packGeometry(buildLandmark(key));
  globalThis.postMessage({ key, geometry }, [...new Set(geometry.attributes.map((a) => a.array.buffer))]);
};
