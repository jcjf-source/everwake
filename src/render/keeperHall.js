/**
 * Close views of a sealed keep and the space behind its door. The entrance
 * borrows the site's own terrain, light and horizon. The room has a floor
 * of its own, with no exterior units or map fog.
 */
import { createTiltView, makeHeightAt, tiltVisibleHexes } from './tiltView.js';
import { BASE_HEX_SIZE as B } from './camera.js';
import { hexWorld, siteModel } from './figurePlace.js';
import { hexesInRange } from '../world/hex.js';

export function gateFrame(site, world, width, height, light) {
  const stair = site.poi.type === 'pass';
  const { at } = site;
  const { has, tileAt } = world;
  const heightAt = makeHeightAt(has, tileAt, null);
  const ground = heightAt(at) / B;
  const center = hexWorld(at);
  const foot = site.foot ? hexWorld(site.foot) : null;
  const facing = foot ? Math.atan2(foot.x - center.x, foot.z - center.z) : 0;
  const factor = 2.93;
  const size = Math.min(height / (stair ? 5.38 : 4.91), width / (stair ? 6.6 : 5.9)) / factor;
  const view = createTiltView({
    x: center.x * B, y: center.z * B, angle: facing + 0.23, zoom: size / B, squash: 0.217,
    cy: height / 2 + (ground + factor * (stair ? 1.738 : 1.491)) * size,
  }, width, height, heightAt, has);
  const figures = [];
  const add = (key, x, y, z, scale = 1, turn = 0, extra = {}) => figures.push({
    key, x: center.x + factor * (Math.cos(facing) * x + Math.sin(facing) * z),
    z: center.z + factor * (Math.cos(facing) * z - Math.sin(facing) * x),
    y: ground + factor * y, turn: facing + turn, scale: factor * scale, veil: 0, lit: 1, bright: 1, ghost: false, ...extra,
  });
  const key = siteModel(site).key;
  // Before the first step will take weight, the door itself stays shut.
  const part = stair ? key.startsWith('gate:stair:ajar') : !!site.keeper;
  const split = stair || site.hall === 'thorn';
  add(part ? key.replace(/:(sealed|ajar)/, ':frame') : key, 0, 0, 0);
  if (part && split) {
    for (const side of [-1, 1]) add(`gate:${stair ? 'stair' : site.hall}:${side < 0 ? 'left' : 'right'}`, 0, 0, 0, 1, 0, { slide: side });
  } else if (part) add(`gate:${site.hall}:slab`, 0, 0, 0, 1, 0, { slide: 0 });
  for (const side of [-1, 1]) {
    add('ruinBrazier', side * 1.065, 0.05, 0.79, 0.81, 0, { light: { color: 0xffac57, power: 1.16, y: 0.55, reach: 1.38 } });
  }
  add('player', -0.483, 0.031, 1.337, stair ? 0.209 : 0.231, Math.PI / 2 + (stair ? 0 : 0.48), { bright: 1.21 });
  return {
    width, height, view, cells: hexesInRange(at, 16).filter(has), has, tileAt, ui: {}, player: at, figures, ...light,
    gate: { stair, part, facing, factor, ground },
    clearings: hexesInRange(at, 4).map(at => ({ at, ...center, radius: factor * (stair ? 2.85 : 2.04) })),
  };
}

/** Move the carved door in its own plane while pushing in on the opening.
 * The gate frame is retained, keeping all the terrain and geometry reusable. */
export function crossingFrame(frame, t) {
  const { view, width, height, gate } = frame;
  const { stair, part, facing, factor, ground } = gate;
  const slide = t * t * (3 - 2 * t);
  const push = slide * slide;
  const size = view.size * (1 + (part ? 1.2 : 0.65) * push);
  const aim = (stair ? 1.738 : 1.491) - push * (stair ? 0.54 : 0.46);
  const camera = createTiltView({
    ...view.cam, angle: facing + 0.23 * (1 - slide), zoom: size / B, squash: view.squash - 0.1 * slide,
    cy: height / 2 + (ground + factor * aim) * size,
  }, width, height, view.heightAt, frame.has);
  const figures = frame.figures.map(f => {
    if (f.slide === undefined) return f;
    if (f.slide === 0) return { ...f, y: f.y - factor * 2.12 * slide };
    const x = f.slide * factor * slide * (stair ? 0.45 : 0.87);
    const z = -factor * 0.31 * slide;
    return { ...f, x: f.x + Math.cos(facing) * x + Math.sin(facing) * z, z: f.z - Math.sin(facing) * x + Math.cos(facing) * z };
  });
  return { ...frame, view: camera, figures };
}

const has = h => {
  const { x, z } = hexWorld(h);
  return Math.abs(x) <= 5.35 && Math.abs(z) < 4.61 && Math.abs(x) + Math.abs(z) < 9;
};
const tileAt = h => ({ ...h, terrain: 'ruinFloor', elevation: 0.42 });
const heightAt = makeHeightAt(has, tileAt, null);

export function hallFrame(id, type, cracked, width, height) {
  const stair = id === 'stair';
  const angle = stair ? -0.681 : id === 'iron' ? -0.392 : 0.339;
  const squash = stair ? 0.408 : 0.474;
  const aim = (stair ? 1.959 : 2.167) / squash;
  const size = Math.min(height / (stair ? 8.34 : 8.98), width / (stair ? 9.8 : 12.65));
  const view = createTiltView({
    x: -Math.sin(angle) * aim * B, y: -Math.cos(angle) * aim * B, angle, squash, zoom: size / B,
  }, width, height, heightAt, has);
  const ground = heightAt({ q: 0, r: 0 }) / B;
  const figures = [];
  const add = (key, x, z, s = 1, turn = 0, lift = 0, o = {}) => figures.push({
    key, x, y: ground + lift, z, scale: s, turn, veil: 0, lit: 1, bright: 1, ghost: false, ...o,
  });
  add(['hall', id, 'inside', ...cracked].join(':'), 0, 0);
  const dark = [0.47, 0.49, 0.53], moss = [0.61, 0.699, 0.521], pale = [0.779, 0.756, 0.706];
  const wardenZ = stair ? -1.8 : -1.5;
  add(type, 0, wardenZ, stair ? 2.209 : id === 'thorn' ? 1.616 : 1.955, -Math.PI / 2 + (stair ? -0.25 : 0.109), stair ? 0.12 : 0.321, { bright: 1.32 });
  add('player', 0, 3, stair ? 0.511 : 0.479, Math.PI / 2 + (stair ? 0.37 : -0.16), stair ? 1.08 : 0, { lamp: true, bright: 1.04 });
  for (const side of [-1, 1]) {
    const fire = ({ iron: 0xff8f4f, stone: 0xffce89, thorn: 0xffb060, stair: 0x5af1fe })[id];
    const x = side * (stair ? 1.598 : 1.93);
    const light = (color, power, y = 1, reach = 2.2) => ({ light: { color, power, y, reach, pulse: 'steady' } });
    add(stair ? 'crystalCluster' : 'ruinBrazier', x, stair ? -1.38 : -1.02, stair ? 1.395 : 1.67, 0.25, stair ? 0.13 : 0.326, light(fire, id === 'stone' ? 2.046 : stair ? 3.953 : 2.954, 1.33));
    if (stair) {
      add('ruinBrazier', side * 1.57, 2.68, 1.33, 0.41, 1.07, light(0xf3ab67, 2.371));
      continue;
    }
    const wall = id === 'iron' ? 'ruinsAshlarWall' : 'ruinsCloisterArcade';
    for (let i = -1; i <= 1; i++) {
      add(wall, side * 5.13, i * 1.927, 1.897, -side * Math.PI / 2, 0, { tint: dark, sy: i > 0 ? 0.74 : 1.37 });
      add('ruinCourseB', side * 5.124, i * 1.928, 1.919, -side * Math.PI / 2, 0, { tint: dark });
    }
    for (let i = 0; i < 3; i++) {
      const x = side * (0.994 + i * 1.877);
      add(wall, x, -3.943, 1.87, 0, 0, { tint: dark, sy: 1.242 });
      add('ruinCourseB', x, -3.984, 1.938, 0, 0, { tint: dark });
      add(id === 'stone' ? 'ruinsAshlarPillar' : 'ruinsCloisterPier', x + 0.838 * side, -3.911, 1.324, 0.09, 0, { sy: 1.378, tint: pale });
    }
    add('ruinPier', side * 4.448, 2.896, 1.87, 0.22, 0, { tint: dark });
    add('ruinCourse', side * 2.822, 3.547, 1.795, -side * 0.419, 0, { tint: dark });
    add('ruinsCloisterPier', side * 3.808, 2.97, 1.37, 0.112, 0, { tint: pale });
    add('ruinBrazier', side * 3.281, 1.356, 1.35, 0.092, 0, light(id === 'thorn' ? 0x88d79d : fire, 1.391, 0.894));
    if (id === 'iron') {
      add('weaponRack', side * 3.802, -2.648, 1.919, -side * 0.652);
      add('guardKit', side * 2.492, 0.928, 1.582, -side * 0.185, 0, { tint: [0.9, 0.55, 0.34] });
      add('guardRug', side * 3.377, -0.818, 1.527, -side * 0.071, 0, { tint: [0.743, 0.404, 0.28] });
      for (let i = 0; i < 3; i++) {
        add('husk', side * 4.221, i * 1.336 - 1.481, 1.34, side === 1 ? Math.PI + 0.112 : -0.097, 0.123, { lit: 0.05, tint: [0.762, 0.761, 0.85] });
      }
      add('guardShields', side * 2.654, -3.921, 1.717, 0, 0.662, { tint: [0.941, 0.557, 0.29] });
    } else if (id === 'thorn') {
      add('ruinsCloisterAltar', side * 3.592, -1.606, 1.81, -side * 0.794, 0, { tint: moss });
      add('courtMoss', side * 2.345, 0.269, 1.917, -side * 0.144);
      add('courtPuddle', side * 1.743, 1.501, 1.317, -side * 0.184, 0, { tint: [0.463, 0.62, 0.42] });
      add('courtIvy', side * 3.224, -3.482, 2.144, -side * 0.165, 0.605);
      add('courtSapling', side * 3.848, -2.649, 3.172, side, 0, { tint: moss });
    } else {
      add('brokenColumn', side * 3.116, 0.41, 1.371, -side * 0.605);
      add('ruinsAshlarPillar', side * 3.624, -2.593, 1.849, 0.05, 0, { sy: 1.241, tint: pale });
      add('ruinsAshlarRubble', side * 3.584, -1.285, 1.579, side * 0.71);
      add('courtMoss', side * 2.301, 0.456, 1.102);
    }
  }
  if (id === 'stone') add('winch', 2.622, 1.933, 1.37, -0.689);
  if (id === 'thorn') add('cryptBones', 2.19, 1.2, 1.41, -0.419);
  if (id === 'iron') add('winch', 2.497, 2.318, 1.219, -0.741);
  return {
    width, height, view, has, tileAt, ui: {}, figures, clearings: [],
    cells: stair ? [] : tiltVisibleHexes(view, has, 1),
    player: { q: -1, r: 2 }, inside: 0.932, lamp: { reach: 2.355, power: 0.792 }, weather: 'clear', turn: 39, wakeBand: 0,
  };
}
