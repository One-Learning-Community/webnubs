<?php

namespace App\Grout\Viewer;

use Illuminate\Http\Response;
use RuntimeException;

/**
 * MIGRATE-035 / ENVELOPE-005: a widget entry's `configVersion` differs from the `configVersion`
 * of its module's installed form schema. The content is invalid, so the page is refused whole;
 * nothing is migrated on the render path (MIGRATE-034).
 */
final class ConfigVersionMismatch extends RuntimeException
{
    public function __construct(
        public readonly string $widgetId,
        public readonly string $module,
        /** the entry's value as stored: absent (null), or anything that is not the installed integer */
        public readonly mixed $declared,
        public readonly int $installed,
    ) {
        $declaredText = $declared === null
            ? 'no configVersion'
            : 'configVersion '.json_encode($declared, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);

        parent::__construct(
            "Widget \"{$widgetId}\" is at {$declaredText}, but module \"{$module}\" is installed with a form schema "
            ."at configVersion {$installed}. Under MIGRATE-035 and ENVELOPE-005 this content is invalid and is not "
            .'rendered. Migrate the content to the installed configVersion and republish it, or reinstall the module '
            .'it was authored against.'
        );
    }

    public function render(): Response
    {
        return response($this->getMessage(), 503, ['Content-Type' => 'text/plain; charset=utf-8']);
    }
}
