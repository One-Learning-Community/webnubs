<?php

namespace WebNubs\Laravel\Registry\Models;

use WebNubs\Laravel\Integrity\AsIntegrity;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Integrity\MalformedIntegrity;
use WebNubs\Laravel\Integrity\UnsupportedHashAlgorithm;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use WebNubs\Laravel\Registry\Remote\Origin;

/**
 * A widget module that passed install-time verification. This table is the
 * install record: the viewer is only ever told about digests listed here.
 *
 * @property string $name the widget's package name, e.g. "@acme/widget-mcq"; one row per installed version
 * @property string $disk the filesystem disk the module's bytes were written to
 * @property array<string, string> $externals the import-map externals the module declares
 * @property Integrity|null $archive_integrity the hash of the archive the widget was installed from, when it came from one
 * @property string|null $version the widget's version, when known
 * @property string|null $origin_registry the registry URL the widget was installed from, when it came from one
 * @property string|null $origin_package the package name it was installed as, with origin_registry
 * @property string $path the LOGICAL path, relative to the Grout public root, e.g. "widgets/webnubs-widget-mcq.js".
 *                        What an author sees and what a legacy content entry names. A module's identity is its
 *                        `integrity`, and a superseded version may share its path with the current one.
 * @property bool $is_current whether this is the version new work uses; exactly one row per name is
 * @property string|null $source the module's path inside the install's `--from`, exactly as given; null when the
 *                               manifest or flags named none, so the basename of `path` was used
 * @property string|null $served_path where the bytes are served, e.g. "widgets/ebfec892542704dd/webnubs-widget-mcq.js".
 *                                    A derived detail of `path` and the bytes (Installer::servedPath), never a key.
 * @property Integrity $integrity
 * @property string $title
 * @property int|null $config_version the installed form schema's `configVersion`; null when the module was installed
 *                                    without a form schema (FORM-001 permits that), and then nothing is compared
 * @property list<array{pattern: string, accept?: list<string>, containers: bool}>|null $slot_fields where config keeps slot ids (FORM-058), or null
 * @property list<array{name: string, syntax: string, default: string|null}>|null $tokens the theming tokens its
 *                                                                                        element manifest declares (MODULE-031), from the verified bytes; null when none.
 * @property list<string>|null $custom_field_tags AUTHORING-004's tag set. NULL means no element manifest was installed;
 *                                                `[]` means one was, and it defines no custom-field elements.
 */
class InstalledModule extends Model
{
    protected $table = 'webnubs_installed_modules';

    protected $fillable = ['name', 'disk', 'externals', 'archive_integrity', 'version', 'path', 'source', 'served_path', 'integrity', 'title', 'config_version', 'slot_fields', 'custom_field_tags', 'tokens', 'origin_registry', 'origin_package', 'is_current'];

    protected function casts(): array
    {
        return [
            'integrity' => AsIntegrity::class,
            'archive_integrity' => AsIntegrity::class,
            'externals' => 'array',
            'config_version' => 'integer',
            'custom_field_tags' => 'array',
            'slot_fields' => 'array',
            'tokens' => 'array',
            'is_current' => 'boolean',
        ];
    }

    /**
     * The version of each module that new work uses: authoring lists, update checks, previews.
     * A superseded version stays installed so content pinned to its hash keeps rendering.
     *
     * @param  Builder<InstalledModule>  $query
     * @return Builder<InstalledModule>
     */
    public function scopeCurrent(Builder $query): Builder
    {
        return $query->where('is_current', true);
    }

    /**
     * The installed version whose bytes hash to `$integrity`, current or not. Either spelling of a
     * digest (hex or base64) finds the same row; something that is not a digest finds nothing.
     */
    public static function findByIntegrity(Integrity|string $integrity): ?self
    {
        try {
            $wanted = $integrity instanceof Integrity ? $integrity : Integrity::parse($integrity);
        } catch (MalformedIntegrity|UnsupportedHashAlgorithm) {
            return null;
        }

        return static::query()->where('integrity', (string) $wanted)->first();
    }

    /** Where the widget was installed from: null unless it came from a registry. */
    public function origin(): ?Origin
    {
        return $this->origin_registry === null || $this->origin_package === null ? null : new Origin($this->origin_registry, $this->origin_package);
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
