// An edit to the settings that breaks variations which fitted before it. The workbench lets the
// edit through and says so: content already written for the widget would break the same way,
// and the way to keep it working is a configVersion bump and a migration.

/**
 * @param {Iterable<string>} invalidBefore Variation ids that did not fit before the edit.
 * @param {Iterable<string>} invalidNow Variation ids that do not fit now.
 * @returns {string[]} The ones the edit broke, sorted.
 */
export function newlyBroken(invalidBefore, invalidNow) {
  const before = new Set(invalidBefore);
  return [...new Set(invalidNow)].filter((id) => !before.has(id)).sort();
}

/**
 * @param {string[]} broken
 * @returns {{tone: 'bad', text: string} | null}
 */
export function breakingWarning(broken) {
  if (broken.length === 0) return null;
  const count = `${broken.length} ${broken.length === 1 ? 'variation' : 'variations'}`;
  return {
    tone: 'bad',
    text:
      `This change breaks ${count}. Content already written for this widget may break too: ` +
      'bump configVersion and add a migration (see packages/migrate/README.md).',
  };
}

/**
 * Follows the folder across saves and pushes, and says which variations the settings broke.
 *
 * A SAVE FROM THE PAGE ARRIVES IN TWO PARTS: the save's reply moves the schema's hash at once,
 * and the checks that say what it broke come later, in the watcher's push. An edit made in
 * another editor brings both together. So a schema change is remembered until the next checks
 * arrive, and those checks are compared with the ones from before the change. A variation that
 * breaks with no schema change (its own file was edited) is not the settings' doing.
 *
 * @returns {{observe: (snapshot: {hash: unknown, checks: unknown, invalid: string[]}) => string[]}}
 *   `observe` returns every variation the settings have broken and that still does not fit.
 */
export function createBreakingTracker() {
  let hash;
  let checks;
  /** The variations that did not fit before the schema change now waiting for its checks. */
  let baseline = [];
  let waiting = false;
  let broken = [];
  return {
    observe(snapshot) {
      if (hash === undefined) {
        ({ hash, checks } = snapshot);
        baseline = snapshot.invalid;
        return [];
      }
      if (snapshot.hash !== hash) {
        hash = snapshot.hash;
        waiting = true;
      }
      if (snapshot.checks !== checks) {
        checks = snapshot.checks;
        if (waiting) {
          broken = [...new Set([...broken, ...newlyBroken(baseline, snapshot.invalid)])].sort();
          waiting = false;
        }
        baseline = snapshot.invalid;
      }
      broken = broken.filter((id) => snapshot.invalid.includes(id));
      return broken;
    },
  };
}
