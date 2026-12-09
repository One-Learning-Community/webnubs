<?php

namespace App\Casts;

use App\Grout\Integrity\Integrity;
use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;

/** @implements CastsAttributes<Integrity, Integrity|string> */
class AsIntegrity implements CastsAttributes
{
    public function get(Model $model, string $key, mixed $value, array $attributes): ?Integrity
    {
        return $value === null ? null : Integrity::parse($value);
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        return $value === null ? null : (string) ($value instanceof Integrity ? $value : Integrity::parse($value));
    }
}
