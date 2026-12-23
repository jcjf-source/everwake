/** The one-file edition resolves the same asset names from its own archive. */
export function asset(name) {
  return globalThis.harbourFiles?.[name]??new URL(name,import.meta.url).href;
}
