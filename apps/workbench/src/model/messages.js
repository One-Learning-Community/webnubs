// The kit's check messages, made plain for the page. The kit writes
// `<file><pointer>: <text>` and sometimes cites a requirement or finding code in brackets;
// the page shows the text beside the field the pointer names, without the code.

/** A bracketed requirement or finding code, such as `(F-49)` or `(FORM-029)`, and the space before it. */
const CODE = /\s*\((?:[A-Z]+-)+\d+(?:,\s*(?:[A-Z]+-)+\d+)*\)/g;

/** `form-schema.json/properties/x: …`, `authoring/en.json: …`, `examples/a.json: …`. */
const LINE = /^((?:[a-z0-9-]+\/)*[a-z0-9-]+\.json)((?:\/[^\s:]*)?): ([\s\S]*)$/i;

/**
 * @param {string} line One problem line from the kit's checks.
 * @returns {{file: string, pointer: string, text: string}} `file` and `pointer` are empty when
 *   the line names neither.
 */
export function plainMessage(line) {
  const match = LINE.exec(line);
  const strip = (text) => text.replace(CODE, '');
  if (match === null) return { file: '', pointer: '', text: strip(line) };
  return { file: match[1], pointer: match[2], text: strip(match[3]) };
}
