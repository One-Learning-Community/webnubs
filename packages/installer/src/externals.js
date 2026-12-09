// MODULE-009's check, made at the only moment it can be made.
//
// The requirement's target is the WIDGET — a distribution must declare what it expects the
// host to resolve. But a declaration nothing reads is a comment, and the installer is the
// one party that holds both halves at once: the declaration, and the list of specifiers
// this deployment actually supplies. spec/protocol/03-module-topology.md's rationale says
// it plainly — "an administrator installing a widget can compare the declared specifiers
// against what the deployment supplies and find the mismatch".
//
// WHAT THIS DOES NOT DO: it does not verify that the declaration is COMPLETE. A widget that
// imports a bare specifier it did not declare is undetectable from the manifest, and finding
// it means parsing the module — which is a different tier of check with a different cost, and
// is not what MODULE-009 obliges an installer to do.

/**
 * @param {unknown} declaration The distribution's declared externals.
 * @param {string[]} supplied The specifiers this deployment resolves by import map.
 * @returns {{ok: boolean, undeclared: string[], unsupplied: string[], reason: string|null}}
 */
export function checkExternals(declaration, supplied) {
  if (declaration === undefined || declaration === null) {
    return { ok: true, undeclared: [], unsupplied: [], reason: null };
  }
  if (!Array.isArray(declaration) || !declaration.every((name) => typeof name === 'string')) {
    return {
      ok: false,
      undeclared: [],
      unsupplied: [],
      reason:
        'The externals declaration must be an array of bare specifier strings. MODULE-009 ' +
        'makes "not self-contained" an auditable property, and a declaration nobody can ' +
        'parse is not auditable.',
    };
  }
  const available = new Set(supplied);
  const unsupplied = declaration.filter((name) => !available.has(name));
  if (unsupplied.length === 0) {
    return { ok: true, undeclared: [], unsupplied: [], reason: null };
  }
  return {
    ok: false,
    undeclared: [],
    unsupplied,
    reason:
      `This deployment does not supply: ${unsupplied.join(', ')}. The widget declares them ` +
      `as host-provided (MODULE-009) and imports them by bare specifier, so the module will ` +
      `fail to evaluate in the browser. Refused at install, where the administrator can act ` +
      `on it, rather than at render, where it arrives as a widget that will not mount and no ` +
      `statement of why.`,
  };
}
