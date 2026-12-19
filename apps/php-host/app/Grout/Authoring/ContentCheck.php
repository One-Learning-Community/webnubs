<?php

namespace App\Grout\Authoring;

use JsonException;
use WebNubs\Laravel\Validation\NeedsAttention;
use WebNubs\Laravel\Validation\NeedsAttentionEntry;
use WebNubs\Laravel\Validation\Settings\SettingsCheck;
use WebNubs\Laravel\Validation\Settings\SettingsError;

/**
 * The browser's two publish checks, run again on the server before a save is written:
 * MIGRATE-044's needs-attention derivation and FORM-026's validation, with webnubs/laravel's
 * NeedsAttention and SettingsCheck, which reach the browser's verdicts (spec/cases/settings/).
 *
 * The form schema's bytes were verified against the install record before they got here. If
 * they are not a JSON object after all, that is a ContentCheckFailed: the check did not run, so
 * nothing is written. The verdict's shape is the one this host's callers have always read.
 */
readonly class ContentCheck
{
    public function __construct(
        private SettingsCheck $settings,
        private NeedsAttention $needsAttention,
    ) {}

    /**
     * @param  mixed  $config  the edited config, as decoded in object mode (so `{}` stays `{}`)
     * @param  string  $schemaText  the form schema's bytes, verified against the install record
     * @param  object|null  $metadata  the document's metadata, where an asset-ref field finds its
     *                                 attribution (FORM-025); without it every asset is unattributed
     * @return array{needsAttention: list<array{pointer: string}>, valid: bool, errors: list<array{pointer: string, keyword: string, message: string}>}
     *
     * @throws ContentCheckFailed
     */
    public function check(mixed $config, string $schemaText, ?object $metadata = null): array
    {
        try {
            $schema = json_decode($schemaText, false, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new ContentCheckFailed("The server's content check could not run, so nothing was saved: the form schema is not JSON ({$e->getMessage()}).");
        }
        if (! is_object($schema)) {
            throw new ContentCheckFailed("The server's content check could not run, so nothing was saved: the form schema is not a JSON object.");
        }

        $verdict = $this->settings->check($config, $schema, $metadata);

        return [
            'needsAttention' => array_map(fn (NeedsAttentionEntry $e) => ['pointer' => $e->pointer], $this->needsAttention->derive($config, $schema)),
            'valid' => $verdict->valid,
            'errors' => array_map(fn (SettingsError $e) => ['pointer' => $e->pointer, 'keyword' => $e->keyword, 'message' => $e->message], $verdict->errors),
        ];
    }
}
