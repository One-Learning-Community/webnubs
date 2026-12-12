<?php

namespace App\Models;

use App\Casts\AsIntegrity;
use App\Grout\Integrity\Integrity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A widget module that passed install-time verification. This table is the
 * install record: the viewer is only ever told about digests listed here.
 *
 * @property string $path the LOGICAL path, relative to the Grout public root, e.g. "widgets/webnubs-widget-mcq.js".
 *                        The row's identity: content and manifests name a module by it.
 * @property string|null $source the module's path inside the install's `--from`, exactly as given; null when the
 *                               manifest or flags named none, so the basename of `path` was used
 * @property string|null $served_path where the bytes are served, e.g. "widgets/ebfec892542704dd/webnubs-widget-mcq.js".
 *                                    A derived detail of `path` and the bytes (ModuleInstaller::servedPath), never a key.
 * @property Integrity $integrity
 * @property string $title
 * @property int|null $config_version the installed form schema's `configVersion`; null when the module was installed
 *                                    without a form schema (FORM-001 permits that), and then nothing is compared
 * @property list<array{name: string, syntax: string, default: string|null}>|null $tokens the theming tokens its
 *                                                                                        element manifest declares (MODULE-031), from the verified bytes; null when none.
 * @property list<string>|null $custom_field_tags AUTHORING-004's tag set. NULL means no element manifest was installed;
 *                                                `[]` means one was, and it defines no custom-field elements.
 */
class InstalledModule extends Model
{
    protected $fillable = ['path', 'source', 'served_path', 'integrity', 'title', 'config_version', 'custom_field_tags', 'tokens'];

    protected function casts(): array
    {
        return [
            'integrity' => AsIntegrity::class,
            'config_version' => 'integer',
            'custom_field_tags' => 'array',
            'tokens' => 'array',
        ];
    }

    /**
     * The module's authoring inputs. NEVER read on the render path (MIGRATE-011).
     *
     * @return HasMany<InstalledModuleFile, $this>
     */
    public function files(): HasMany
    {
        return $this->hasMany(InstalledModuleFile::class);
    }
}
