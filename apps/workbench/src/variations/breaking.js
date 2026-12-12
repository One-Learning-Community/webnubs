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
