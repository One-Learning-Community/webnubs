// The widget's own verdict on a config, for FormRoot's `checkConfig` (LIFECYCLE-031).
//
// The class is loaded through the page's viewer, by the same reference rules, install gate and
// verified registration the preview mounts it with, so the editor asks the very module learners
// get. A module that cannot be loaded does not block the form: it refuses every publish with a
// reason instead, because publishing unchecked is the silent pass the check exists to prevent.

/**
 * @param {{loadWidgetClasses: Function, checkConfigWith: Function}} viewer The page's viewer.
 * @param {{origins: object, manifest: object, content: {widgets: Array<object>}}} preview
 * @param {string} widgetId The entry being edited.
 * @param {string} locale The page's locale, for the widget's messages.
 * @returns {Promise<(config: unknown) => Array<{pointer: string, message: string}>>}
 */
export async function widgetCheckFor(viewer, preview, widgetId, locale) {
    const refuseAll = (reason) => () => [
        {
            pointer: '',
            message: `The widget could not be loaded to check these settings (${reason}).`,
        },
    ];
    let loaded;
    try {
        loaded = await viewer.loadWidgetClasses({
            origins: preview.origins,
            manifest: preview.manifest,
            content: {
                widgets: preview.content.widgets.filter((entry) => entry.widgetId === widgetId),
            },
        });
    } catch (error) {
        return refuseAll(error instanceof Error ? error.message : String(error));
    }
    const found = loaded.get(widgetId);
    if (found === undefined) return refuseAll('the entry is not in the preview');
    if (!found.ok) return refuseAll(found.message);
    return (config) => viewer.checkConfigWith(found.WidgetClass, config, { locale });
}
