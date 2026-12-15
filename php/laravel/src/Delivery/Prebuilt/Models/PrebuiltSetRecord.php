<?php

namespace WebNubs\Laravel\Delivery\Prebuilt\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * A prebuilt set this host holds. Exactly one row per kind is active: the build the pages map.
 *
 * @property string $kind 'runtime' or 'player'
 * @property string $build the set's tree digest, 16 hex
 * @property string $disk the disk the set was placed on
 * @property string $path the folder on that disk, `<module_prefix>/<dir>/<build>`
 * @property array<string, mixed> $manifest runtime.json / player.json as installed
 * @property bool $active
 */
class PrebuiltSetRecord extends Model
{
    protected $table = 'webnubs_prebuilt_sets';

    protected $fillable = ['kind', 'build', 'disk', 'path', 'manifest', 'active'];

    /** What the last PrebuiltSet call did with this set: installed, activated or unchanged. Not stored. */
    public string $outcome = 'installed';

    /** The version of the npm package a set was installed from, when it came from one. Not stored. */
    public ?string $packageVersion = null;

    protected function casts(): array
    {
        return ['manifest' => 'array', 'active' => 'boolean'];
    }
}
