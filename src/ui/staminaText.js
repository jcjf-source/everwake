/**
 * Text for stamina, route costs, the Home estimate, and stamina refusals.
 * Pure; unit tested, and mirrored by the browser check.
 */

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** "Stamina 24/28" */
export const describeStamina = (stamina, dayStamina) => `Stamina ${stamina}/${dayStamina}`;

/** "24 of 28 stamina left today" */
export const describeStaminaLabel = (stamina, dayStamina) => `${stamina} of ${dayStamina} stamina left today`;

/** "Fatigue −4" (or "" when 0). */
export const describeFatigue = (fatigue) => (fatigue > 0 ? `Fatigue −${fatigue}` : '');

/**
 * The route cost from systems/stamina.js routeEstimate:
 * "9 stamina (you have 18)" or "9 stamina (3 short today · you have 6)".
 */
export function describeRouteStamina(e) {
  if (e.covered) return `${e.stamina} stamina (you have ${e.available})`;
  return `${e.stamina} stamina (${e.shortfall} short today · you have ${e.available})`;
}

/**
 * The Home estimate (systems/stamina.js homeEstimate):
 * "Home 14 stamina", "Home 14 stamina (4 short today)",
 * "Home: free from here", "Home: you are on sanctuary ground", "Home: no known route".
 */
export function describeHome(h) {
  if (h.status === 'home') return 'Home: you are on sanctuary ground';
  if (h.status !== 'ok') return 'Home: no known route';
  if (h.stamina === 0) return 'Home: free from here';
  if (h.covered) return `Home ${h.stamina} stamina`;
  return `Home ${h.stamina} stamina (${h.shortfall} short today)`;
}

/** An action stamina cannot pay for: "Forest · q 3, r −2 · needs 4 stamina, you have 1 · make camp". */
export const describeNoStamina = (label, cost, stamina) =>
  `${label} · needs ${cost} stamina, you have ${stamina} · make camp`;

/** Travel stopped before a step stamina cannot pay for; the rest of the route stays previewed. */
export const describeOutOfStamina = (label, done, total, cost, stamina) =>
  `Out of stamina after ${done} of ${plural(total, 'step', 'steps')}: the next step needs ${cost}, you have ${stamina} · make camp to continue to ${label}`;
