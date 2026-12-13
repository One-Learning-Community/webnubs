<?php

namespace App\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;
use InvalidArgumentException;
use stdClass;
use UnexpectedValueException;

/**
 * A content envelope's widget list, with each widget's `config` exactly as authored.
 *
 * The column is decoded in OBJECT mode, as WebNubs\Laravel\Delivery\State\AttemptRecord decodes learner
 * state. Assoc decoding (`json_decode($json, true)`, which the `array`, `json` and
 * `collection` casts use) loses information: `{}` becomes `[]` and `{"0":"z"}` becomes
 * `["z"]`, so the page would hand a widget a value nobody authored.
 *
 * Each entry is converted to an array SHALLOWLY, so the host-defined keys (`widgetId`,
 * `module`, `config`, `configVersion`) read as array keys. Every value below that, `config`
 * above all, stays as the object-mode decoder produced it: a JSON object is a stdClass,
 * however empty or numeric-keyed, and a JSON array is a PHP list.
 *
 * The built-in `object` cast is not used either. Eloquent's dirty check for the built-in
 * object and collection casts compares assoc-decoded values
 * (`HasAttributes::originalIsEquivalent`), so `{}` and `[]` compare equal there and an update
 * between them is silently dropped. A class cast falls through to a raw-string comparison, so
 * that update is dirty and saved.
 *
 * @implements CastsAttributes<list<array<string, mixed>>, array<int, mixed>>
 */
class AsContentWidgets implements CastsAttributes
{
    private const FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR;

    /** @return list<array<string, mixed>>|null */
    public function get(Model $model, string $key, mixed $value, array $attributes): ?array
    {
        if ($value === null) {
            return null;
        }

        $decoded = json_decode((string) $value, false, 512, JSON_THROW_ON_ERROR);

        if (! is_array($decoded) || ! array_is_list($decoded)) {
            throw new UnexpectedValueException("The \"{$key}\" column must hold a JSON array of widget objects.");
        }

        return array_map(function (mixed $widget) use ($key): array {
            if (! $widget instanceof stdClass) {
                throw new UnexpectedValueException("Every entry in the \"{$key}\" column must be a JSON object.");
            }

            return get_object_vars($widget);
        }, $decoded);
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        if ($value === null) {
            return null;
        }

        if (! is_array($value)) {
            throw new InvalidArgumentException("\"{$key}\" must be a list of widget entries.");
        }

        return json_encode($value, self::FLAGS);
    }
}
