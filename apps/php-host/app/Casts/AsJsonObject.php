<?php

namespace App\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;
use InvalidArgumentException;
use stdClass;
use UnexpectedValueException;

/**
 * A JSON object column decoded in OBJECT mode, so `{}` stays `{}` and a numeric-keyed object
 * stays an object (the reasons AsContentWidgets gives). Null is null.
 *
 * @implements CastsAttributes<stdClass, stdClass>
 */
class AsJsonObject implements CastsAttributes
{
    private const FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR;

    public function get(Model $model, string $key, mixed $value, array $attributes): ?stdClass
    {
        if ($value === null) {
            return null;
        }
        $decoded = json_decode((string) $value, false, 512, JSON_THROW_ON_ERROR);
        if (! $decoded instanceof stdClass) {
            throw new UnexpectedValueException("The \"{$key}\" column must hold a JSON object.");
        }

        return $decoded;
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        if ($value === null) {
            return null;
        }
        if (! $value instanceof stdClass) {
            throw new InvalidArgumentException("\"{$key}\" must be a JSON object.");
        }

        return json_encode($value, self::FLAGS);
    }
}
