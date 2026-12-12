// The content the stage boots for one variation: one widget, the installed module, the
// variation's config with its images resolved, their attribution, and its saved state as the
// seed. The same shape the gallery boots, so the widget runs here as it does on a real page.

/** Where the server serves the widget's example images. */
const MEDIA_BASE = '/__workbench/examples/';

/** A copy of `config` with every string that names a credited image resolved. */
function resolveCredited(config, credits, base) {
  if (typeof config === 'string') {
    return Object.hasOwn(credits, config) ? new URL(config, base).href : config;
  }
  if (Array.isArray(config)) return config.map((item) => resolveCredited(item, credits, base));
  if (config === null || typeof config !== 'object') return config;
  return Object.fromEntries(
    Object.entries(config).map(([key, value]) => [key, resolveCredited(value, credits, base)]),
  );
}

/**
 * @param {{
 *   installed: {path: string, integrity: string, title: string, tokens?: Array<{name: string, syntax: string, default?: string}>},
 *   schema: {configVersion?: number},
 *   id: string,
 *   example: {config: object, savedState?: unknown, tokens?: Record<string, string>, credits?: Record<string, {title: string, author: string, license: string}>},
 *   tokens?: Record<string, string>,
 *   href: string,
 * }} options `href` is the page's address; `tokens`, the Tokens panel's live values, defaults
 *   to the example's own.
 */
export function stageContent({ installed, schema, id, example, tokens = example.tokens, href }) {
  const root = new URL('/', href).href;
  const credits = example.credits ?? {};
  const base = new URL(MEDIA_BASE, href).href;
  const assets = Object.entries(credits).map(([path, credit]) => ({
    source: new URL(path, base).href,
    ...credit,
  }));
  const configVersion = Number.isInteger(schema?.configVersion) ? schema.configVersion : 1;
  return {
    origins: { primary: root, mirror: root },
    manifest: {
      [installed.integrity]: {
        title: installed.title,
        ...(installed.tokens === undefined ? {} : { tokens: installed.tokens }),
      },
    },
    content: {
      schemaVersion: 1,
      contentInstanceId: `workbench-${id}`,
      ...(assets.length === 0 ? {} : { metadata: { assets } }),
      widgets: [
        {
          widgetId: 'stage',
          module: {
            origin: 'primary',
            path: `./${installed.path}`,
            integrity: installed.integrity,
          },
          config: resolveCredited(example.config, credits, base),
          configVersion,
          ...(tokens === undefined ? {} : { tokens }),
        },
      ],
    },
    seeds: new Map(example.savedState === undefined ? [] : [['stage', example.savedState]]),
  };
}
