/**
 * How an enemy is called inside a sentence: "the wolf", "a wolf"; a lord
 * (data/enemies.js `lord`) by its name alone, "Greymane", "the Red Hart",
 * since there is only the one. Pure; unit tested.
 */
import { ENEMY_TYPES } from '../data/enemies.js';

const lower = (s) => s[0].toLowerCase() + s.slice(1);
const upper = (s) => s[0].toUpperCase() + s.slice(1);

/** A lord's name in the middle of a sentence ("The Red Hart" → "the Red Hart"), or null for any other. */
const lordName = (type) => (ENEMY_TYPES[type]?.lord ? ENEMY_TYPES[type].name.replace(/^The /, 'the ') : null);

/** "the wolf", "Greymane", "the Red Hart". */
export const theEnemy = (type) => lordName(type) ?? `the ${lower(ENEMY_TYPES[type].name)}`;
/** The same at the start of a sentence. */
export const TheEnemy = (type) => upper(theEnemy(type));
/** "a wolf", "an adder", "Greymane". */
export const anEnemy = (type) => lordName(type) ?? `${/^[aeiou]/i.test(ENEMY_TYPES[type].name) ? 'an' : 'a'} ${lower(ENEMY_TYPES[type].name)}`;
