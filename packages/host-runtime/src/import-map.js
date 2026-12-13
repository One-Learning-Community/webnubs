// runtime.json to an import map. A host in another language does the same few lines itself;
// this is the JavaScript copy, for hosts and pages that run Node.

/**
 * @typedef {{range: string, lowest: string, highest: string}} SubstrateVersions
 * @typedef {{
 *   package: string, version: string, build: string,
 *   imports: Record<string, string>, viewer: string, files: Record<string, string>,
 *   substrates: Array<{specifier: string} & SubstrateVersions>,
 *   optional: Record<string, {imports: Record<string, string>}>
 * }} RuntimeManifest
 */

/**
 * The import map a page carries for the runtime published at `baseUrl`. `@webnubs/viewer` is
 * always mapped. With `integrity`, every file gets an entry, the shared chunks included, because a
 * chunk is imported by relative URL and a URL with no entry loads unchecked. An optional set's
 * files are mapped, and given integrity, only when the set is named.
 *
 * @param {RuntimeManifest} manifest
 * @param {string} baseUrl ends in `/`
 * @param {{optional?: string[], integrity?: boolean}} [options]
 * @returns {{imports: Record<string, string>, integrity?: Record<string, string>}}
 */
export function importMapFrom(manifest, baseUrl, { optional = [], integrity = false } = {}) {
  for (const set of optional) {
    if (!Object.hasOwn(manifest.optional, set)) {
      throw new Error(`importMapFrom: runtime.json has no optional set "${set}"`);
    }
  }
  const optionalFiles = (sets) =>
    new Set(sets.flatMap((set) => Object.values(manifest.optional[set].imports)));
  const chosen = optional.flatMap((set) => Object.entries(manifest.optional[set].imports));
  const imports = Object.fromEntries(
    [...Object.entries(manifest.imports), ['@webnubs/viewer', manifest.viewer], ...chosen].map(
      ([specifier, file]) => [specifier, `${baseUrl}${file}`],
    ),
  );
  if (!integrity) return { imports };

  const left = optionalFiles(Object.keys(manifest.optional));
  for (const file of optionalFiles(optional)) left.delete(file);
  return {
    imports,
    integrity: Object.fromEntries(
      Object.entries(manifest.files)
        .filter(([file]) => !left.has(file))
        .map(([file, value]) => [`${baseUrl}${file}`, value]),
    ),
  };
}

/**
 * The substrate versions a host declares (MODULE-003, MODULE-004).
 *
 * @param {RuntimeManifest} manifest
 * @returns {Array<{specifier: string} & SubstrateVersions>}
 */
export function substrateClaims(manifest) {
  return manifest.substrates;
}
