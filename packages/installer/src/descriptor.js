// The distribution descriptor (`grout.json`) and the listed install manifest, checked
// against spec/protocol/03-module-topology.md §8.7. Plain JavaScript with no dependencies,
// like the rest of this package: a host in any language can read this file as the
// definition of what the shared cases in `spec/cases/distribution/` mean.
//
// A CHECK RETURNS EVERY FAULT, EACH AT ITS DEEPEST POINTER, because an administrator who
// fixes one fault and is shown the next has been made to run the install five times. The
// codes are the ones `spec/cases/README.md` names; the `requirement` on each fault is the
// rule it enforces, for the refusal line a host prints.

/**
 * @typedef {{pointer: string, code: string, requirement: string}} Fault
 * @typedef {{valid: boolean, faults: Fault[]}} Verdict
 */

const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const LOCALE = /^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$/;
const NAME = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;

/** The base64 digest each algorithm produces, and the lowercase hex form of the same. */
const DIGESTS = {
  sha256: { base64: /^[A-Za-z0-9+/]{43}=$/, hex: /^[0-9a-f]{64}$/ },
  sha384: { base64: /^[A-Za-z0-9+/]{64}$/, hex: /^[0-9a-f]{96}$/ },
  sha512: { base64: /^[A-Za-z0-9+/]{86}==$/, hex: /^[0-9a-f]{128}$/ },
};

/** The members that hold one file, and the extension each file's path must end in. */
const FILE_MEMBERS = /** @type {const} */ ({
  module: '.js',
  elementManifest: '.json',
  formSchema: '.json',
  migrations: '.js',
});
const MEMBERS = new Set([
  'descriptorVersion',
  'name',
  'title',
  'externals',
  'catalogs',
  'authoring',
  ...Object.keys(FILE_MEMBERS),
]);

/** The members of `authoring` (MODULE-041). */
const AUTHORING_MEMBERS = ['module', 'elements'];

/** The names the HTML specification reserves, which no custom element may take. */
const RESERVED_ELEMENT_NAMES = new Set([
  'annotation-xml',
  'color-profile',
  'font-face',
  'font-face-src',
  'font-face-uri',
  'font-face-format',
  'font-face-name',
  'missing-glyph',
]);

/** A valid custom element name, as far as a descriptor is held to it (MODULE-041). */
const ELEMENT_NAME = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/;
const REQUIRED = ['descriptorVersion', 'name', 'title', 'module', 'externals'];

/** @param {string} key */
const escapeKey = (key) => key.replaceAll('~', '~0').replaceAll('/', '~1');

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * @param {unknown} value
 * @param {string} extension
 * @returns {boolean} Whether the value is a path MODULE-035 allows.
 */
function isPath(value, extension) {
  return (
    typeof value === 'string' &&
    value.endsWith(extension) &&
    value.split('/').every((segment) => SEGMENT.test(segment))
  );
}

/** @param {unknown} value */
function isBareSpecifier(value) {
  return (
    typeof value === 'string' &&
    value !== '' &&
    !value.startsWith('.') &&
    !value.startsWith('/') &&
    !SCHEME.test(value)
  );
}

/**
 * Whether an integrity value is INTEGRITY-014's: `<algorithm>-<digest>`, the digest base64
 * or (which a host MAY accept, and this one does) lowercase hex.
 *
 * @param {string} value
 */
function isIntegrity(value) {
  const dash = value.indexOf('-');
  if (dash <= 0) return false;
  const algorithm = value.slice(0, dash);
  if (!Object.hasOwn(DIGESTS, algorithm)) return false;
  const digest = value.slice(dash + 1);
  const forms = DIGESTS[/** @type {keyof typeof DIGESTS} */ (algorithm)];
  return forms.base64.test(digest) || forms.hex.test(digest);
}

/**
 * The algorithm and digest of a valid integrity value in one form, so a value in base64 and the
 * same digest in hex compare equal.
 *
 * @param {string} value A value `isIntegrity` accepted.
 */
function digestOf(value) {
  const dash = value.indexOf('-');
  const algorithm = value.slice(0, dash);
  const digest = value.slice(dash + 1);
  const forms = DIGESTS[/** @type {keyof typeof DIGESTS} */ (algorithm)];
  const hex = forms.hex.test(digest)
    ? digest
    : Array.from(atob(digest), (char) => char.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  return `${algorithm}-${hex}`;
}

/**
 * @param {Fault[]} faults
 * @param {string} pointer
 * @param {string} code
 * @param {string} requirement
 */
function fault(faults, pointer, code, requirement) {
  faults.push({ pointer, code, requirement });
}

/**
 * One file: a bare path in a descriptor, a `{path, integrity}` object in a listed entry.
 *
 * @param {Fault[]} faults
 * @param {string} pointer
 * @param {unknown} value
 * @param {string} extension
 * @param {boolean} listed
 * @param {Map<string, string>} [seen] In a listed entry, each path met so far and its digest
 *   (INTEGRITY-013: one path carries one integrity value wherever it is listed).
 */
function checkFile(faults, pointer, value, extension, listed, seen) {
  if (!listed) {
    if (typeof value !== 'string') fault(faults, pointer, 'wrong-type', 'MODULE-034');
    else if (!isPath(value, extension)) fault(faults, pointer, 'bad-path', 'MODULE-035');
    return;
  }
  if (!isObject(value)) {
    fault(faults, pointer, 'wrong-type', 'INTEGRITY-013');
    return;
  }
  for (const key of Object.keys(value)) {
    if (key !== 'path' && key !== 'integrity') {
      fault(faults, `${pointer}/${escapeKey(key)}`, 'unknown-member', 'INTEGRITY-013');
    }
  }
  const before = faults.length;
  if (!('path' in value)) fault(faults, `${pointer}/path`, 'missing-member', 'INTEGRITY-013');
  else checkFile(faults, `${pointer}/path`, value.path, extension, false);
  const pathOk = faults.length === before && typeof value.path === 'string';
  if (!('integrity' in value)) {
    fault(faults, `${pointer}/integrity`, 'missing-member', 'INTEGRITY-013');
  } else if (typeof value.integrity !== 'string') {
    fault(faults, `${pointer}/integrity`, 'wrong-type', 'INTEGRITY-014');
  } else if (!isIntegrity(value.integrity)) {
    fault(faults, `${pointer}/integrity`, 'bad-integrity', 'INTEGRITY-014');
  } else if (pathOk && seen) {
    const digest = digestOf(value.integrity);
    const earlier = seen.get(value.path);
    if (earlier !== undefined && earlier !== digest) {
      fault(faults, `${pointer}/integrity`, 'bad-integrity', 'INTEGRITY-013');
    } else seen.set(value.path, digest);
  }
}

/**
 * The `authoring` member: the authoring module and the elements it supplies (MODULE-041).
 *
 * @param {Fault[]} faults
 * @param {string} base The pointer of `authoring`.
 * @param {Record<string, unknown>} doc The descriptor or listed entry holding it.
 * @param {boolean} listed
 * @param {Map<string, string>} [seen]
 * @param {Record<string, string>} [paths] The one-file members that passed their own check.
 */
function checkAuthoring(faults, base, doc, listed, seen, paths = {}) {
  const authoring = doc.authoring;
  if (!isObject(authoring)) {
    fault(faults, base, 'wrong-type', 'MODULE-041');
    return;
  }
  for (const key of Object.keys(authoring)) {
    if (!AUTHORING_MEMBERS.includes(key)) {
      fault(faults, `${base}/${escapeKey(key)}`, 'unknown-member', 'MODULE-041');
    }
  }
  for (const key of AUTHORING_MEMBERS) {
    if (!(key in authoring)) fault(faults, `${base}/${key}`, 'missing-member', 'MODULE-041');
  }
  if ('module' in authoring) {
    const before = faults.length;
    checkFile(faults, `${base}/module`, authoring.module, '.js', listed, seen);
    // One file cannot be two modules: a learner's page would then load the editor's code, or
    // the editor would import upgrade steps as controls. Compared only with a member that
    // passed its own check, so a faulty `module` is reported once, where it is.
    const own = isObject(authoring.module) ? authoring.module.path : authoring.module;
    if (
      faults.length === before &&
      typeof own === 'string' &&
      (own === paths.module || own === paths.migrations)
    ) {
      fault(faults, `${base}/module`, 'bad-path', 'MODULE-041');
    }
  }
  if ('elements' in authoring) {
    const elements = authoring.elements;
    if (!Array.isArray(elements)) fault(faults, `${base}/elements`, 'wrong-type', 'MODULE-041');
    else if (elements.length === 0) fault(faults, `${base}/elements`, 'bad-element', 'MODULE-041');
    else {
      const met = new Set();
      elements.forEach((entry, index) => {
        const pointer = `${base}/elements/${index}`;
        if (typeof entry !== 'string') fault(faults, pointer, 'wrong-type', 'MODULE-041');
        else if (!ELEMENT_NAME.test(entry) || RESERVED_ELEMENT_NAMES.has(entry) || met.has(entry)) {
          fault(faults, pointer, 'bad-element', 'MODULE-041');
        }
        met.add(entry);
      });
    }
  }
}

/**
 * The members of one descriptor, or of one listed entry (`listed`), at `base`.
 *
 * @param {Fault[]} faults
 * @param {string} base
 * @param {unknown} doc
 * @param {boolean} listed
 */
function checkMembers(faults, base, doc, listed) {
  if (!isObject(doc)) {
    fault(faults, base, 'wrong-type', listed ? 'INTEGRITY-013' : 'MODULE-034');
    return;
  }
  const at = (/** @type {string} */ key) => `${base}/${escapeKey(key)}`;
  const seen = listed ? new Map() : undefined;

  if ('descriptorVersion' in doc) {
    const version = doc.descriptorVersion;
    if (typeof version !== 'number' || !Number.isInteger(version)) {
      fault(faults, at('descriptorVersion'), 'wrong-type', 'MODULE-034');
    } else if (version !== 1) {
      // A later version's other members mean something this check cannot know.
      fault(faults, at('descriptorVersion'), 'unsupported-version', 'MODULE-034');
      return;
    }
  }
  for (const key of REQUIRED) {
    if (!(key in doc)) fault(faults, at(key), 'missing-member', 'MODULE-034');
  }
  for (const key of Object.keys(doc)) {
    if (!MEMBERS.has(key)) fault(faults, at(key), 'unknown-member', 'MODULE-034');
  }

  if ('name' in doc) {
    const name = doc.name;
    if (typeof name !== 'string') fault(faults, at('name'), 'wrong-type', 'MODULE-034');
    else if (Array.from(name).length > 214 || !NAME.test(name)) {
      fault(faults, at('name'), 'bad-name', 'MODULE-036');
    }
  }
  if ('title' in doc) {
    const title = doc.title;
    if (typeof title !== 'string') fault(faults, at('title'), 'wrong-type', 'MODULE-034');
    else if (title === '' || Array.from(title).length > 200 || CONTROL.test(title)) {
      fault(faults, at('title'), 'bad-title', 'MODULE-036');
    }
  }
  /** @type {Record<string, string>} Each one-file member that passed its own check, and its path. */
  const paths = {};
  for (const [key, extension] of Object.entries(FILE_MEMBERS)) {
    if (!(key in doc)) continue;
    const before = faults.length;
    checkFile(faults, at(key), doc[key], extension, listed, seen);
    const path = isObject(doc[key]) ? doc[key].path : doc[key];
    if (faults.length === before && typeof path === 'string') paths[key] = path;
  }
  if ('catalogs' in doc) {
    const catalogs = doc.catalogs;
    if (!isObject(catalogs)) fault(faults, at('catalogs'), 'wrong-type', 'MODULE-034');
    else {
      for (const [tag, value] of Object.entries(catalogs)) {
        const pointer = `${at('catalogs')}/${escapeKey(tag)}`;
        if (!LOCALE.test(tag)) fault(faults, pointer, 'bad-locale', 'MODULE-035');
        checkFile(faults, pointer, value, '.json', listed, seen);
      }
    }
  }
  if ('authoring' in doc) checkAuthoring(faults, at('authoring'), doc, listed, seen, paths);
  if ('externals' in doc) {
    const externals = doc.externals;
    if (!Array.isArray(externals)) fault(faults, at('externals'), 'wrong-type', 'MODULE-034');
    else {
      externals.forEach((entry, index) => {
        const pointer = `${at('externals')}/${index}`;
        if (typeof entry !== 'string') fault(faults, pointer, 'wrong-type', 'MODULE-034');
        else if (!isBareSpecifier(entry)) fault(faults, pointer, 'bad-specifier', 'MODULE-034');
      });
    }
  }
}

/**
 * Check a `grout.json` document (MODULE-033 .. MODULE-036).
 *
 * @param {unknown} doc The parsed document.
 * @returns {Verdict}
 */
export function checkDescriptor(doc) {
  /** @type {Fault[]} */
  const faults = [];
  checkMembers(faults, '', doc, false);
  return { valid: faults.length === 0, faults };
}

/**
 * Check a listed install manifest, `{"modules": [ … ]}` (INTEGRITY-013, INTEGRITY-014).
 *
 * @param {unknown} doc The parsed document.
 * @returns {Verdict}
 */
export function checkListedManifest(doc) {
  /** @type {Fault[]} */
  const faults = [];
  if (!isObject(doc)) {
    fault(faults, '', 'wrong-type', 'INTEGRITY-013');
    return { valid: false, faults };
  }
  for (const key of Object.keys(doc)) {
    if (key !== 'modules') fault(faults, `/${escapeKey(key)}`, 'unknown-member', 'INTEGRITY-013');
  }
  const modules = doc.modules;
  if (!('modules' in doc)) fault(faults, '/modules', 'missing-member', 'INTEGRITY-013');
  else if (!Array.isArray(modules)) fault(faults, '/modules', 'wrong-type', 'INTEGRITY-013');
  else if (modules.length === 0) {
    // An install of nothing is refused, and it is said as a missing member.
    fault(faults, '/modules', 'missing-member', 'INTEGRITY-013');
  } else {
    modules.forEach((entry, index) => checkMembers(faults, `/modules/${index}`, entry, true));
  }
  return { valid: faults.length === 0, faults };
}
