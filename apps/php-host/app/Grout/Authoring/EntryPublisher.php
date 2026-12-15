<?php

namespace App\Grout\Authoring;

use App\Models\ContentInstance;
use Closure;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Publishing one widget entry: the author page's save, from its first gate to its one write.
 * AuthorController::update keeps the HTTP concerns (the entry and its installed module, the
 * body's size and shape) and delegates everything below to this, and the conformance tier's
 * `authoring` adapter calls the same method, so both publish through one path.
 *
 * The order, which is FormRoot's and 13-migrations.md's (the gates ask different questions):
 *  1. the configVersion (MIGRATE-037): an entry is published only at its installed revision;
 *  2. needs-attention (MIGRATE-044) and then validation (FORM-026), both re-run in node with the
 *     browser's own functions (ContentCheck) against the form schema's bytes, re-verified
 *     against the install record;
 *  3. one transaction that replaces the one entry's config and configVersion together.
 *
 * Returns `['ok' => true]`, or `['ok' => false, 'reason' => 'config-version'|'needs-attention'|
 * 'invalid', 'problems' => [{pointer, message}]]`, with the author page's own messages.
 *
 * If the gates cannot run (the schema bytes, given lazily so they are verified only after the
 * configVersion gate, no longer match; or ContentCheck fails), it throws PublishUnavailable
 * carrying the original, and nothing is written. A fault in the write propagates unchanged.
 *
 * Not final, so a test can bind a recording double in the container.
 */
class EntryPublisher
{
    public function __construct(private readonly ContentCheck $check) {}

    /**
     * @param  mixed  $config  the edited config, decoded in object mode (so `{}` stays `{}`)
     * @param  ?int  $installedConfigVersion  the module's installed form schema revision
     * @param  string|Closure(): string  $schemaText  the form schema's verified bytes, or how to verify them
     * @param  ?object  $tokens  the entry's theme values (ENVELOPE-036), shape-checked by the caller: null
     *                           leaves the stored ones as they are, an empty object removes them
     * @return array{ok: true}|array{ok: false, reason: string, problems: list<array{pointer: string, message: string}>}
     *
     * @throws PublishUnavailable
     */
    public function publish(
        ContentInstance $content,
        string $widgetId,
        mixed $config,
        int $configVersion,
        ?int $installedConfigVersion,
        string $modulePath,
        string|Closure $schemaText,
        ?object $tokens = null,
        ?array $moduleReference = null,
    ): array {
        if ($configVersion !== $installedConfigVersion) {
            return self::refused('config-version', [[
                'pointer' => '',
                'message' => "This config was edited against configVersion {$configVersion} of the widget's form schema, "
                    ."but \"{$modulePath}\" is installed at configVersion {$installedConfigVersion}. Under MIGRATE-037 an entry "
                    .'is published only at its installed configVersion. Nothing was saved; reload the page to edit it against the installed form schema.',
            ]]);
        }

        // The browser's two gates again, because a client gate alone is not a gate. The schema is
        // the installed bytes, verified now; a check that cannot run writes nothing.
        try {
            $verdict = $this->check->check($config, is_string($schemaText) ? $schemaText : $schemaText());
        } catch (RuntimeException $e) { // a ContentCheckFailed, or bytes that no longer match their install record
            throw new PublishUnavailable($e->getMessage(), previous: $e);
        }

        if ($verdict['needsAttention'] !== []) {
            return self::refused('needs-attention', array_map(fn (array $entry) => [
                'pointer' => $entry['pointer'],
                'message' => 'This field is required, has no default and has no value. Fill it in, then publish (MIGRATE-044).',
            ], $verdict['needsAttention']));
        }

        if (! $verdict['valid']) {
            return self::refused('invalid', array_map(fn (array $error) => [
                'pointer' => $error['pointer'],
                'message' => $error['message'],
            ], $verdict['errors']));
        }

        DB::transaction(function () use ($content, $widgetId, $config, $configVersion, $tokens, $moduleReference) {
            // Re-read inside the transaction. SQLite runs it IMMEDIATE (the write lock is taken at
            // BEGIN), so nothing can change the row between this read and the write.
            $fresh = ContentInstance::whereKey($content->getKey())->firstOrFail();
            // The authoring copy (quick task 260928-g4h, R3): under a pending draft the edit joins
            // it and the published copy is untouched; with none, this writes `widgets` as before.
            $widgets = $fresh->authoringWidgets();
            $index = self::indexOf($widgets, $widgetId) ?? abort(404);

            // ONE literal carrying both members: there is no state in which the config is new
            // and the configVersion old, or the reverse (ENVELOPE-029, MIGRATE-036/037).
            // Every other key keeps its value and its position.
            $widgets[$index] = [...$widgets[$index], 'config' => $config, 'configVersion' => $configVersion];

            // An entry still stored as a bare logical path is pinned, here, to the module the author
            // just edited it against, so a later update cannot change what it renders. An entry that
            // already names a module by hash keeps its pin, even when a newer version is installed.
            if ($moduleReference !== null && is_string($widgets[$index]['module'] ?? null)) {
                $widgets[$index]['module'] = $moduleReference;
            }

            // The author's theme for this entry, saved with its config. Absent: kept as stored
            // (the page sends none when the host declines authors' values, so switching that back
            // on brings them back). Empty: removed, so the entry carries no empty `tokens`.
            if ($tokens !== null) {
                if (get_object_vars($tokens) === []) {
                    unset($widgets[$index]['tokens']);
                } else {
                    $widgets[$index]['tokens'] = $tokens;
                }
            }

            $fresh->replaceAuthoringWidgets($widgets);
            $fresh->save();
        });

        return ['ok' => true];
    }

    /** @param list<array<string, mixed>> $widgets */
    private static function indexOf(array $widgets, string $widgetId): ?int
    {
        foreach ($widgets as $i => $widget) {
            if (($widget['widgetId'] ?? null) === $widgetId) {
                return $i;
            }
        }

        return null;
    }

    /**
     * @param  list<array{pointer: string, message: string}>  $problems
     * @return array{ok: false, reason: string, problems: list<array{pointer: string, message: string}>}
     */
    private static function refused(string $reason, array $problems): array
    {
        return ['ok' => false, 'reason' => $reason, 'problems' => $problems];
    }
}
