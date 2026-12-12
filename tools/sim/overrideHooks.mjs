/**
 * Module hooks for `--set` (tools/sim/overrides.mjs): a data module that has
 * a value set is loaded with its `Object.freeze(` calls taken out and the
 * assignments added at its end, so every module that imports it (and reads
 * it as it loads) sees the new value. Nothing on disk is changed.
 */
let sets = [];

export function initialize(data) {
  sets = data?.sets ?? [];
}

/** The statement that sets one value, refusing a path that isn't there or a value of another kind. */
function assignment({ name, path, value, raw }) {
  return `;(() => {
  let at = ${name};
  const path = ${JSON.stringify(path)};
  const fail = (why) => { throw new Error(${JSON.stringify(`--set ${raw}: `)} + why); };
  for (const key of path.slice(0, -1)) {
    if (at === null || typeof at !== 'object' || !(key in at)) fail('there is no "' + key + '" (there is: ' + Object.keys(at ?? {}).join(', ') + ')');
    at = at[key];
  }
  const last = path.at(-1);
  if (at === null || typeof at !== 'object' || !(last in at)) fail('there is no "' + last + '" (there is: ' + Object.keys(at ?? {}).join(', ') + ')');
  const value = ${JSON.stringify(value)};
  const kind = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);
  if (kind(at[last]) !== kind(value)) fail('it is a ' + kind(at[last]) + ' (' + JSON.stringify(at[last]) + '), not a ' + kind(value));
  at[last] = value;
})();
`;
}

export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  const mine = sets.filter((s) => s.url === url);
  if (!mine.length || result.source == null) return result;
  const source = String(Buffer.from(result.source)).replaceAll('Object.freeze(', '(');
  return { ...result, source: `${source}\n${mine.map(assignment).join('')}` };
}
