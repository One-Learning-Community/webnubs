<?php

namespace WebNubs\Laravel\Registry\Models;

use WebNubs\Laravel\Integrity\AsIntegrity;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Integrity\Integrity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One hash-verified, non-module file of an installed widget distribution: its element manifest,
 * form schema, a locale catalog or its migrations entry. The bytes sit under the PRIVATE
 * authoring root (`config('webnubs.registry.authoring_disk')` under `authoring_prefix`), content-addressed and never overwritten.
 *
 * The render path never reads this table (MIGRATE-011): the viewer reads only
 * `webnubs_installed_modules` columns.
 *
 * @property int $installed_module_id
 * @property FileRole $role
 * @property string $locale `''` unless the role is catalog
 * @property Integrity $integrity
 * @property string $stored_path relative to the authoring root, `<hex16>/<canonical name>`
 * @property string $source_path relative to the install's `--from`, as the manifest gave it
 */
class InstalledModuleFile extends Model
{
    protected $table = 'webnubs_installed_module_files';

    protected $fillable = ['installed_module_id', 'role', 'locale', 'integrity', 'stored_path', 'source_path'];

    protected function casts(): array
    {
        return [
            'integrity' => AsIntegrity::class,
            'role' => FileRole::class,
        ];
    }

    /** @return BelongsTo<InstalledModule, $this> */
    public function module(): BelongsTo
    {
        return $this->belongsTo(InstalledModule::class, 'installed_module_id');
    }
}
