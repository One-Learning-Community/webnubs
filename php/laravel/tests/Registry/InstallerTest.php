<?php

namespace Tests\Registry;

use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Registry\FolderReader;
use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Registry\IntegrityMismatch;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;
use WebNubs\Laravel\Registry\Distribution\Distribution;
use WebNubs\Laravel\Registry\Placement\Placement;
use WebNubs\Laravel\Registry\Placement\PlacementFactory;

/**
 * Verify all, check all, place, record. The distribution comes from a folder here, which is the
 * folder reader's job; what is under test is what the installer does with it, on a local disk.
 *
 * Every refusal asserts that nothing was installed: both tables empty, nothing on either disk,
 * nothing in staging. Where a prior install exists, its rows and files are unchanged.
 */
final class InstallerTest extends PackageTestCase
{
    use InstallsDistributions;

    protected const MODULE = 'export const w = 1;';

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpDistributionRoots();
        $this->write('w.js', self::MODULE);
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();

        parent::tearDown();
    }

    private static function hex(string $bytes): string
    {
        return substr(hash('sha256', $bytes), 0, 16);
    }

    /** @param callable(): mixed $install */
    private function refused(callable $install): InstallRefused
    {
        try {
            $install();
        } catch (InstallRefused $e) {
            return $e;
        }
        $this->fail('expected the install to be refused');
    }

    // ------------------------------------------------------------ a module, placed and recorded

    #[Test]
    public function a_module_is_placed_at_its_content_addressed_path_and_recorded(): void
    {
        $rows = $this->installListed([self::descriptor()]);

        $served = 'widgets/'.self::hex(self::MODULE).'/w.js';
        $this->assertSame(self::MODULE, file_get_contents("{$this->publicRoot}/grout/{$served}"));
        $this->assertFileDoesNotExist("{$this->publicRoot}/grout/widgets/w.js", 'the logical path is never written');
        $this->assertSame([], self::entriesUnder($this->staging));

        $this->assertCount(1, $rows);
        $row = InstalledModule::sole();
        $this->assertSame('@acme/w', $row->name);
        $this->assertSame('widgets/w.js', $row->path);
        $this->assertSame($served, $row->served_path);
        $this->assertSame('wn', $row->disk);
        $this->assertSame('w.js', $row->source);
        $this->assertSame($this->sri('w.js'), (string) $row->integrity);
        $this->assertNull($row->archive_integrity);
        $this->assertNull($row->version);
        $this->assertSame($served, Installer::servedPath('widgets/w.js', hash('sha256', self::MODULE)));
    }

    #[Test]
    public function a_pinned_sha512_installs_and_the_directory_is_still_named_from_sha256(): void
    {
        $this->installListed([self::descriptor()], ['w.js' => $this->sri('w.js', 'sha512')]);

        $row = InstalledModule::sole();
        $this->assertSame($this->sri('w.js', 'sha512'), (string) $row->integrity);
        $this->assertSame('widgets/'.self::hex(self::MODULE).'/w.js', $row->served_path);
    }

    #[Test]
    public function an_npm_style_base64_sha512_pins_the_module(): void
    {
        $npm = 'sha512-'.base64_encode(hash('sha512', self::MODULE, true));

        $this->installListed([self::descriptor()], ['w.js' => $npm]);

        $this->assertSame($this->sri('w.js', 'sha512'), (string) InstalledModule::sole()->integrity);
    }

    #[Test]
    public function trust_on_first_install_records_the_digest_it_computed(): void
    {
        $this->installTrusting(self::descriptor());

        $this->assertSame('sha256-'.hash('sha256', self::MODULE), (string) InstalledModule::sole()->integrity);
    }

    #[Test]
    public function externals_and_title_come_from_the_descriptor(): void
    {
        $this->installListed([self::descriptor('@acme/w', 'w.js', ['title' => 'Warm-up quiz', 'externals' => ['lit', 'lit/decorators.js']])]);

        $row = InstalledModule::sole();
        $this->assertSame('Warm-up quiz', $row->title);
        $this->assertSame(['lit', 'lit/decorators.js'], $row->externals);
    }

    #[Test]
    public function archive_integrity_and_version_are_recorded_when_the_reader_supplies_them(): void
    {
        $distribution = FolderReader::trust($this->source, \WebNubs\Laravel\Registry\Distribution\Descriptor::fromJson(json_encode(self::descriptor())));
        $m = $distribution->modules[0];
        $withArchive = new \WebNubs\Laravel\Registry\Distribution\DistributionModule(
            $m->descriptor, $m->moduleBytes, $m->moduleIntegrity, $m->files, 'a.tgz', 'sha512-'.base64_encode(hash('sha512', 'archive', true)), '1.4.0',
        );

        $this->installer()->install(new Distribution([$withArchive]));

        $row = InstalledModule::sole();
        $this->assertSame('1.4.0', $row->version);
        $this->assertSame('sha512-'.hash('sha512', 'archive'), (string) $row->archive_integrity);
    }

    #[Test]
    public function an_install_with_no_module_is_refused(): void
    {
        $this->assertStringContainsString('Nothing to install', $this->refused(fn () => $this->installer()->install(new Distribution([])))->getMessage());
        $this->assertNothingInstalled();
    }

    // ------------------------------------------------------------ reinstalling and collisions

    #[Test]
    public function reinstalling_identical_bytes_touches_nothing(): void
    {
        $this->installTrusting(self::descriptor());
        $served = "{$this->publicRoot}/grout/".InstalledModule::sole()->served_path;
        $backdated = time() - 3600;
        touch($served, $backdated);

        $this->installTrusting(self::descriptor());
        clearstatcache();

        $this->assertSame($backdated, filemtime($served));
        $this->assertSame(1, InstalledModule::count());
        $this->assertSame(['w.js'], array_values(array_diff(scandir(dirname($served)), ['.', '..'])));
    }

    #[Test]
    public function reinstalling_the_same_name_with_new_bytes_adds_a_row_and_keeps_the_old_file(): void
    {
        // ENVELOPE-015: the bytes at a URL never change. New bytes get a new URL.
        $this->installListed([self::descriptor()]);
        $first = InstalledModule::sole();
        $old = "{$this->publicRoot}/grout/{$first->served_path}";

        $this->write('w.js', 'export const w = 2;');
        $this->installListed([self::descriptor()]);

        $this->assertSame(2, InstalledModule::count(), 'the new bytes are a second version');
        $this->assertFalse($first->fresh()->is_current);
        $row = InstalledModule::current()->sole();
        $this->assertNotSame($first->id, $row->id);
        $this->assertSame('widgets/'.self::hex('export const w = 2;').'/w.js', $row->served_path);
        $this->assertSame('sha256-'.hash('sha256', 'export const w = 2;'), (string) $row->integrity);
        $this->assertSame(self::MODULE, file_get_contents($old), 'the old bytes stay where they were');
        $this->assertSame('export const w = 2;', file_get_contents("{$this->publicRoot}/grout/{$row->served_path}"));
    }

    #[Test]
    public function reinstalling_updates_title_and_externals_and_replaces_the_file_rows(): void
    {
        $this->write('en.json', '{"a":"A"}');
        $this->installListed([self::descriptor('@acme/w', 'w.js', ['catalogs' => ['en' => 'en.json']])]);

        $this->installListed([self::descriptor('@acme/w', 'w.js', ['title' => 'New title', 'externals' => ['lit']])]);

        $row = InstalledModule::sole();
        $this->assertSame('New title', $row->title);
        $this->assertSame(['lit'], $row->externals);
        $this->assertSame(0, InstalledModuleFile::count(), 'a module\'s file rows are exactly what its last install verified');
    }

    #[Test]
    public function a_different_name_on_a_taken_module_file_is_refused_naming_the_holder(): void
    {
        $this->installListed([self::descriptor('@a/x', 'w.js')]);
        $before = self::entriesUnder($this->publicRoot);
        $this->write('other/w.js', 'export const other = 1;');

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@b/y', 'other/w.js')]));

        $this->assertSame(
            'widgets/w.js is already installed as "@a/x"; "@b/y" can\'t take its place. Rename its module file. (MODULE-038)',
            $e->getMessage(),
        );
        $this->assertSame('@a/x', InstalledModule::sole()->name);
        $this->assertSame($before, self::entriesUnder($this->publicRoot), 'the refused widget placed nothing');
        $this->assertSame([], self::entriesUnder($this->staging));
    }

    #[Test]
    public function a_collision_found_only_at_record_time_still_removes_what_this_run_placed(): void
    {
        // A concurrent install can take the module file after the early check and before the
        // record. A placement that plants the rival row as the module lands simulates it.
        $this->app->bind(PlacementFactory::class, fn () => new class extends PlacementFactory
        {
            public function for(string $disk, string $prefix, string $staging): Placement
            {
                $real = parent::for($disk, $prefix, $staging);

                return new class($real) implements Placement
                {
                    public function __construct(private readonly Placement $real) {}

                    public function put(string $path, string $bytes, string $sha256, array &$created): void
                    {
                        $this->real->put($path, $bytes, $sha256, $created);
                        if (str_starts_with($path, 'widgets/')) {
                            InstalledModule::firstOrCreate(['name' => '@rival/w'], [
                                'disk' => 'wn', 'path' => 'widgets/w.js', 'integrity' => 'sha256-'.hash('sha256', 'x'),
                                'title' => 'Rival', 'externals' => [],
                            ]);
                        }
                    }

                    public function remove(array $created): void
                    {
                        $this->real->remove($created);
                    }

                    public function correctType(string $path): void
                    {
                        $this->real->correctType($path);
                    }

                    public function forget(string $path): void
                    {
                        $this->real->forget($path);
                    }
                };
            }
        });

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js')]));

        $this->assertSame(
            'widgets/w.js is already installed as "@rival/w"; "@acme/w" can\'t take its place. Rename its module file. (MODULE-038)',
            $e->getMessage(),
        );
        $this->assertSame(['@rival/w'], InstalledModule::pluck('name')->all(), 'the rival keeps its row; ours was rolled back');
        $this->assertSame([], self::entriesUnder($this->publicRoot), 'what this run placed is removed');
        $this->assertSame([], self::entriesUnder($this->staging));
    }

    #[Test]
    public function a_failed_install_does_not_delete_a_file_a_committed_row_now_uses(): void
    {
        // Two overlapping installs of one widget place one content-addressed file. This run
        // placed it; the other run committed a row that points at it; then this run fails.
        $served = Installer::servedPath('widgets/w.js', hash('sha256', self::MODULE));
        $this->app->bind(PlacementFactory::class, fn () => new class($served) extends PlacementFactory
        {
            public function __construct(private readonly string $served) {}

            public function for(string $disk, string $prefix, string $staging): Placement
            {
                $real = parent::for($disk, $prefix, $staging);

                return new class($real, $this->served) implements Placement
                {
                    public function __construct(private readonly Placement $real, private readonly string $served) {}

                    public function put(string $path, string $bytes, string $sha256, array &$created): void
                    {
                        $this->real->put($path, $bytes, $sha256, $created);
                        if ($path === $this->served) {
                            InstalledModule::create([
                                'name' => '@other/run', 'disk' => 'wn', 'path' => 'widgets/other.js', 'served_path' => $path,
                                'integrity' => 'sha256-'.hash('sha256', 'other'), 'title' => 'Other', 'externals' => [],
                            ]);
                        }
                    }

                    public function remove(array $created): void
                    {
                        $this->real->remove($created);
                    }

                    public function correctType(string $path): void
                    {
                        $this->real->correctType($path);
                    }

                    public function forget(string $path): void
                    {
                        $this->real->forget($path);
                    }
                };
            }
        });
        InstalledModule::creating(function (InstalledModule $row) {
            if ($row->name === '@acme/w') {
                throw new \RuntimeException('the record failed');
            }
        });

        try {
            $this->installListed([self::descriptor('@acme/w', 'w.js')]);
            $this->fail('expected the install to fail');
        } catch (\RuntimeException $e) {
            $this->assertSame('the record failed', $e->getMessage());
        }

        $this->assertSame(['@other/run'], InstalledModule::pluck('name')->all());
        $this->assertSame(self::MODULE, file_get_contents("{$this->publicRoot}/grout/{$served}"), 'the file the other row points at survives');
        $this->assertSame([], self::entriesUnder($this->staging));
    }

    #[Test]
    public function a_failed_install_still_removes_what_no_committed_row_uses(): void
    {
        InstalledModule::creating(function (InstalledModule $row) {
            throw new \RuntimeException('the record failed');
        });

        try {
            $this->installListed([self::descriptor('@acme/w', 'w.js')]);
            $this->fail('expected the install to fail');
        } catch (\RuntimeException) {
        }

        $this->assertSame([], self::entriesUnder($this->publicRoot));
        $this->assertSame([], self::entriesUnder($this->staging));
    }

    #[Test]
    public function a_path_or_source_wider_than_its_column_is_refused_before_anything_is_placed(): void
    {
        $long = str_repeat('d/', 130).'w.js';
        $this->write($long, 'export const w = 1;');

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', $long)]));

        $this->assertStringContainsString('255', $e->getMessage());
        $this->assertStringContainsString('source', $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function two_modules_with_one_name_in_one_install_are_refused(): void
    {
        $this->write('b/b.js', 'export const b = 1;');

        $e = $this->refused(fn () => $this->installListed([
            self::descriptor('@acme/w', 'w.js'),
            self::descriptor('@acme/w', 'b/b.js'),
        ]));

        $this->assertStringContainsString('"@acme/w" twice', $e->getMessage());
        $this->assertStringContainsString('MODULE-038', $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function two_modules_with_one_module_file_name_in_one_install_are_refused(): void
    {
        $this->write('b/w.js', 'export const b = 1;');

        $e = $this->refused(fn () => $this->installListed([
            self::descriptor('@acme/one', 'w.js'),
            self::descriptor('@acme/two', 'b/w.js'),
        ]));

        $this->assertStringContainsString('"@acme/one" and "@acme/two" both bring widgets/w.js', $e->getMessage());
        $this->assertStringContainsString('MODULE-038', $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function two_different_widgets_install_side_by_side(): void
    {
        $this->write('b.js', 'export const b = 1;');

        $this->installListed([self::descriptor('@acme/w', 'w.js'), self::descriptor('@acme/b', 'b.js')]);

        $this->assertSame(['widgets/b.js', 'widgets/w.js'], InstalledModule::orderBy('path')->pluck('path')->all());
    }

    // ------------------------------------------------------------ nothing half-installed

    #[Test]
    public function a_refused_install_writes_nothing_and_records_nothing(): void
    {
        $this->write('form-schema.json', json_encode(['configVersion' => 1, 'type' => 'object', 'properties' => ['a' => ['type' => 'string', 'pattern' => '^(a+)+$']]]));
        $before = self::entriesUnder($this->publicRoot);
        $beforePrivate = self::entriesUnder($this->privateRoot);

        $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json'])]));

        $this->assertSame($before, self::entriesUnder($this->publicRoot));
        $this->assertSame($beforePrivate, self::entriesUnder($this->privateRoot));
        $this->assertSame(0, InstalledModule::count());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_mismatch_on_any_module_installs_none_of_them(): void
    {
        // INTEGRITY-001 is "before install" for the whole set; INTEGRITY-002 rejects the mismatch.
        $this->write('b.js', 'export const b = 2;');
        $manifest = $this->listed([self::descriptor('@acme/w', 'w.js'), self::descriptor('@acme/b', 'b.js')]);
        $this->write('b.js', 'export const b = 3;');

        $e = $this->refused(fn () => $this->installer()->install(FolderReader::read($this->source, $manifest)));

        $this->assertInstanceOf(IntegrityMismatch::class, $e);
        $this->assertStringContainsString('mismatch', $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_module_hash_mismatch_names_the_module_what_was_pinned_and_what_was_found(): void
    {
        $wrong = 'sha256-'.hash('sha256', 'not these bytes');

        $e = $this->refused(fn () => $this->installListed([self::descriptor()], ['w.js' => $wrong]));

        $this->assertInstanceOf(IntegrityMismatch::class, $e);
        $this->assertStringContainsString('widgets/w.js', $e->getMessage());
        $this->assertStringContainsString($wrong, $e->getMessage());
        $this->assertStringContainsString($this->sri('w.js'), $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function different_bytes_already_at_a_module_digest_path_are_refused(): void
    {
        $planted = "{$this->publicRoot}/grout/widgets/".self::hex(self::MODULE).'/w.js';
        $this->write(basename($planted), 'export const w = "someone else";', dirname($planted));

        $e = $this->refused(fn () => $this->installTrusting(self::descriptor()));

        $this->assertStringContainsString('never overwritten', $e->getMessage());
        $this->assertStringContainsString('ENVELOPE-015', $e->getMessage());
        $this->assertSame('export const w = "someone else";', file_get_contents($planted));
        $this->assertSame(0, InstalledModule::count());
    }

    #[Test]
    public function a_refusal_partway_through_removes_only_what_this_run_created(): void
    {
        $this->write('b.js', 'export const b = 1;');
        $planted = "{$this->publicRoot}/grout/widgets/".self::hex('export const b = 1;').'/b.js';
        $this->write(basename($planted), 'export const b = "someone else";', dirname($planted));
        $before = self::entriesUnder($this->publicRoot);

        $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js'), self::descriptor('@acme/b', 'b.js')]));

        $this->assertSame($before, self::entriesUnder($this->publicRoot), 'w.js and the directory made for it are gone');
        $this->assertSame('export const b = "someone else";', file_get_contents($planted));
        $this->assertSame(0, InstalledModule::count());
    }

    #[Test]
    public function temp_copies_are_staged_outside_the_web_root(): void
    {
        // With the staging directory unwritable, an install that staged anywhere under the disk
        // would still succeed. It must refuse, and leave the disk exactly as it was.
        mkdir($this->staging, 0o755, true);
        chmod($this->staging, 0o555);
        if (is_writable($this->staging)) {
            $this->markTestSkipped('This user can write to a read-only directory.');
        }

        $this->refused(fn () => $this->installTrusting(self::descriptor()));

        $this->assertSame(0, InstalledModule::count());
        $this->assertSame([], self::entriesUnder($this->publicRoot));
    }

    #[Test]
    public function a_successful_install_leaves_nothing_in_staging_and_only_final_files_on_the_disk(): void
    {
        $this->installTrusting(self::descriptor());

        $this->assertSame([], self::entriesUnder($this->staging));
        $this->assertSame(
            ['grout', 'grout/widgets', 'grout/widgets/'.self::hex(self::MODULE), 'grout/widgets/'.self::hex(self::MODULE).'/w.js'],
            self::entriesUnder($this->publicRoot),
        );
    }

    #[Test]
    public function installs_onto_a_memory_disk_end_to_end(): void
    {
        $this->useMemoryDisk('mem');
        config(['webnubs.registry.module_disk' => 'mem']);

        $this->installTrusting(self::descriptor());

        $served = 'grout/widgets/'.self::hex(self::MODULE).'/w.js';
        $this->assertSame(self::MODULE, Storage::disk('mem')->get($served));
        $row = InstalledModule::sole();
        $this->assertSame('mem', $row->disk);
        $this->assertSame([], self::entriesUnder($this->staging));
    }

    #[Test]
    public function a_refused_install_onto_a_memory_disk_leaves_the_disk_empty(): void
    {
        $this->useMemoryDisk('mem');
        config(['webnubs.registry.module_disk' => 'mem']);
        InstalledModule::create([
            'name' => '@rival/w', 'disk' => 'mem', 'path' => 'widgets/w.js', 'integrity' => 'sha256-'.hash('sha256', 'x'),
            'title' => 'Rival', 'externals' => [],
        ]);

        $this->refused(fn () => $this->installTrusting(self::descriptor()));

        $this->assertSame([], Storage::disk('mem')->allFiles());
    }

    // ------------------------------------------------------------ every role

    #[Test]
    public function a_form_schema_installs_verified_gated_stored_privately_and_recorded(): void
    {
        $schema = $this->write('form-schema.json', self::schemaJson(3));

        $this->installListed([self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json'])]);

        $hex = self::hex($schema);
        $this->assertSame($schema, file_get_contents("{$this->privateRoot}/authoring/{$hex}/form-schema.json"));
        $this->assertSame(
            ['grout', 'grout/widgets', 'grout/widgets/'.self::hex(self::MODULE), 'grout/widgets/'.self::hex(self::MODULE).'/w.js'],
            self::entriesUnder($this->publicRoot),
            'the schema is not on the public disk',
        );

        $module = InstalledModule::sole();
        $this->assertSame(3, $module->config_version);
        $file = InstalledModuleFile::sole();
        $this->assertSame($module->id, $file->installed_module_id);
        $this->assertSame('form-schema', $file->role->value);
        $this->assertSame('', $file->locale);
        $this->assertSame('sha256-'.hash('sha256', $schema), (string) $file->integrity);
        $this->assertSame("{$hex}/form-schema.json", $file->stored_path);
        $this->assertSame('form-schema.json', $file->source_path);
    }

    #[Test]
    public function a_nested_pattern_is_refused_naming_the_file_the_rule_and_both_pointers(): void
    {
        $this->write('form-schema.json', json_encode([
            'configVersion' => 1,
            'type' => 'object',
            'properties' => ['a' => ['type' => 'array', 'items' => ['$defs' => ['d' => [
                'patternProperties' => ['^x' => ['type' => 'string', 'pattern' => '^a+$']],
            ]]]]],
        ]));

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json'])]));

        $this->assertStringContainsString('form-schema.json of widgets/w.js: FORM-041 at /properties/a/items/$defs/d/patternProperties:', $e->getMessage());
        $this->assertStringContainsString('FORM-041 at /properties/a/items/$defs/d/patternProperties/^x/pattern:', $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_form_schema_hash_mismatch_is_refused_naming_the_file_and_requirements(): void
    {
        $this->write('form-schema.json', self::schemaJson(1));

        $e = $this->refused(fn () => $this->installListed(
            [self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json'])],
            ['form-schema.json' => 'sha256-'.hash('sha256', 'not these bytes')],
        ));

        $this->assertStringContainsString('form-schema.json', $e->getMessage());
        $this->assertStringContainsString('FORM-002', $e->getMessage());
        $this->assertStringContainsString('INTEGRITY-002', $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_catalog_a_schema_an_element_manifest_and_migrations_are_stored_by_canonical_name(): void
    {
        $catalog = $this->write('authoring/en.json', '{"a.label":"A"}');
        $schema = $this->write('form-schema.json', self::schemaJson(1));
        $elements = $this->write('dist/custom-elements.json', self::elementManifest());
        $migrations = $this->write('migrations.js', 'export const migrations = [{ from: 1, to: 2 }];');

        $this->installListed([self::descriptor('@acme/w', 'w.js', [
            'elementManifest' => 'dist/custom-elements.json', 'formSchema' => 'form-schema.json',
            'catalogs' => ['en' => 'authoring/en.json'], 'migrations' => 'migrations.js',
        ])]);

        foreach ([
            ['element-manifest', '', $elements, 'custom-elements.json', 'dist/custom-elements.json'],
            ['form-schema', '', $schema, 'form-schema.json', 'form-schema.json'],
            ['catalog', 'en', $catalog, 'en.json', 'authoring/en.json'],
            ['migrations', '', $migrations, 'migrations.js', 'migrations.js'],
        ] as [$role, $locale, $bytes, $name, $sourcePath]) {
            $stored = self::hex($bytes)."/{$name}";
            $this->assertSame($bytes, file_get_contents("{$this->privateRoot}/authoring/{$stored}"), $role);
            $this->assertSame(1, InstalledModuleFile::where([
                'role' => $role, 'locale' => $locale, 'stored_path' => $stored, 'source_path' => $sourcePath,
                'integrity' => 'sha256-'.hash('sha256', $bytes),
            ])->count(), $role);
        }
        $this->assertSame(4, InstalledModuleFile::count());
        $this->assertSame('w.js', InstalledModule::sole()->source);
        // MIGRATE-011: no authoring file is reachable from the public disk.
        $this->assertSame(
            ['grout', 'grout/widgets', 'grout/widgets/'.self::hex(self::MODULE), 'grout/widgets/'.self::hex(self::MODULE).'/w.js'],
            self::entriesUnder($this->publicRoot),
        );
    }

    #[Test]
    public function a_catalog_hash_mismatch_in_a_two_module_install_refuses_the_whole_install(): void
    {
        $this->write('b/b.js', 'export const b = 1;');
        $this->write('form-schema.json', self::schemaJson(1));
        $this->write('b/form-schema.json', self::schemaJson(2));
        $this->write('authoring/en.json', '{"a.label":"A"}');

        $e = $this->refused(fn () => $this->installListed([
            self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json']),
            self::descriptor('@acme/b', 'b/b.js', ['formSchema' => 'b/form-schema.json', 'catalogs' => ['en' => 'authoring/en.json']]),
        ], ['authoring/en.json' => 'sha256-'.hash('sha256', '{}')]));

        foreach (['authoring/en.json', 'catalog', 'FORM-029', 'INTEGRITY-002'] as $needle) {
            $this->assertStringContainsString($needle, $e->getMessage());
        }
        $this->assertNothingInstalled();
    }

    /** @return array<string, array{string, string}> catalog bytes => expected refusal */
    public static function badCatalogs(): array
    {
        return [
            'a number value' => ['{"a":"x","b":1}', 'FORM-028 at /b:'],
            'an object value' => ['{"a":{"b":"c"}}', 'FORM-028 at /a:'],
            'a key needing escapes' => ['{"x/y~z":null}', 'FORM-028 at /x~1y~0z:'],
            'a list' => ['["z"]', 'FORM-028 at (document root):'],
            'a string' => ['"z"', 'FORM-028 at (document root):'],
            'not JSON' => ['{', 'FORM-028 at (document root):'],
        ];
    }

    #[Test]
    #[DataProvider('badCatalogs')]
    public function a_catalog_that_is_not_a_flat_string_map_is_refused(string $bytes, string $expected): void
    {
        $this->write('authoring/en.json', $bytes);

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js', ['catalogs' => ['en' => 'authoring/en.json']])]));

        $this->assertStringContainsString("authoring/en.json of widgets/w.js: {$expected}", $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_numeric_keyed_catalog_is_an_object_and_is_accepted(): void
    {
        $this->write('authoring/en.json', '{"0":"z"}');

        $this->installListed([self::descriptor('@acme/w', 'w.js', ['catalogs' => ['en' => 'authoring/en.json']])]);

        $this->assertSame(1, InstalledModuleFile::where(['role' => 'catalog', 'locale' => 'en'])->count());
    }

    /** A form schema with one custom field naming $element. */
    private static function customSchema(string $element): string
    {
        return self::schemaJson(1, ['properties' => [
            'spot' => ['type' => 'string', 'x-grout' => ['label' => 'w.spot', 'field' => 'custom', 'element' => $element]],
        ]]);
    }

    private const AUTHORING = ['module' => 'authoring.js', 'elements' => ['acme-spot-field', 'acme-hint-field']];

    #[Test]
    public function the_custom_field_tag_set_is_the_descriptors_authoring_elements(): void
    {
        $bytes = $this->write('authoring.js', 'export const customFields = {};');

        $this->installListed([self::descriptor('@acme/w', 'w.js', ['authoring' => self::AUTHORING])]);

        $this->assertSame(['acme-hint-field', 'acme-spot-field'], InstalledModule::sole()->custom_field_tags);
        $file = InstalledModuleFile::where(['role' => 'authoring-module'])->sole();
        $this->assertSame(self::hex($bytes).'/authoring.js', $file->stored_path);
        $this->assertSame($bytes, file_get_contents("{$this->privateRoot}/authoring/{$file->stored_path}"));
    }

    #[Test]
    public function a_distribution_with_no_authoring_member_has_an_empty_tag_set(): void
    {
        $this->write('custom-elements.json', self::elementManifest(['acme-hotspot-picker']));
        $this->installListed([self::descriptor('@acme/w', 'w.js', ['elementManifest' => 'custom-elements.json'])]);
        $this->assertSame([], InstalledModule::sole()->custom_field_tags);

        $this->installListed([self::descriptor('@acme/w', 'w.js')]);
        $this->assertSame([], InstalledModule::sole()->custom_field_tags);
    }

    #[Test]
    public function a_schema_naming_an_element_the_distribution_supplies_is_installed(): void
    {
        $this->write('authoring.js', 'export const customFields = {};');
        $this->write('form-schema.json', self::customSchema('acme-spot-field'));

        $this->installListed([self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json', 'authoring' => self::AUTHORING])]);

        $this->assertSame(1, InstalledModule::count());
    }

    #[Test]
    public function a_schema_naming_an_element_the_distribution_does_not_supply_is_refused(): void
    {
        $this->write('authoring.js', 'export const customFields = {};');
        $this->write('form-schema.json', self::customSchema('acme-other-field'));

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json', 'authoring' => self::AUTHORING])]));

        $this->assertStringContainsString('form-schema.json of widgets/w.js: MODULE-043 at /properties/spot/x-grout/element:', $e->getMessage());
        $this->assertStringContainsString('acme-other-field', $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_schema_naming_an_element_is_refused_when_the_descriptor_has_no_authoring_member(): void
    {
        $this->write('form-schema.json', json_encode(['configVersion' => 1, 'type' => 'object', 'properties' => [
            'regions' => ['type' => 'array', 'x-grout' => ['label' => 'w.regions', 'field' => 'repeat'], 'items' => ['type' => 'object', 'properties' => [
                'spot' => ['type' => 'string', 'x-grout' => ['label' => 'w.spot', 'field' => 'custom', 'element' => 'acme-spot-field']],
            ]]],
        ]]));

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json'])]));

        $this->assertStringContainsString('MODULE-043 at /properties/regions/items/properties/spot/x-grout/element:', $e->getMessage());
        $this->assertNothingInstalled();
    }

    /** @return array<string, array{array<string, mixed>, string}> */
    public static function elementPositions(): array
    {
        $field = ['type' => 'string', 'x-grout' => ['label' => 'w.spot', 'field' => 'custom', 'element' => 'acme-other-field']];

        return [
            'additionalProperties' => [['additionalProperties' => $field], '/additionalProperties/x-grout/element'],
            'prefixItems' => [['properties' => ['a' => ['type' => 'array', 'prefixItems' => [$field]]]], '/properties/a/prefixItems/0/x-grout/element'],
            'dependentSchemas' => [['dependentSchemas' => ['a' => ['properties' => ['b' => $field]]]], '/dependentSchemas/a/properties/b/x-grout/element'],
        ];
    }

    #[Test]
    #[DataProvider('elementPositions')]
    public function an_unsupplied_element_is_refused_wherever_a_subschema_can_sit(array $extra, string $pointer): void
    {
        // MODULE-043 is about the whole schema, so the walk covers every subschema position the
        // form schema gate walks, not only the ones a form is drawn from today.
        $this->write('authoring.js', 'export const customFields = {};');
        $this->write('form-schema.json', json_encode(['configVersion' => 1, 'type' => 'object', ...$extra]));

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json', 'authoring' => self::AUTHORING])]));

        $this->assertStringContainsString("MODULE-043 at {$pointer}:", $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function an_object_named_x_grout_inside_a_default_is_data_and_is_not_read(): void
    {
        $this->write('authoring.js', 'export const customFields = {};');
        $this->write('form-schema.json', self::schemaJson(1, ['default' => ['x-grout' => ['element' => 'acme-other-field']]]));

        $this->installListed([self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json', 'authoring' => self::AUTHORING])]);

        $this->assertSame(1, InstalledModule::count());
    }

    #[Test]
    public function an_authoring_module_too_large_to_serve_is_refused_at_install(): void
    {
        // The authoring route serves at most AuthoringFiles::MAX_BYTES. A file over that would
        // install and then never reach an editor, with an error that blames the install record.
        $this->write('authoring.js', 'export const customFields = {};//'.str_repeat('x', \WebNubs\Laravel\Registry\AuthoringFiles::MAX_BYTES));

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js', ['authoring' => self::AUTHORING])]));

        $this->assertStringContainsString('authoring.js', $e->getMessage());
        $this->assertStringContainsString((string) \WebNubs\Laravel\Registry\AuthoringFiles::MAX_BYTES, $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_migrations_entry_too_large_to_serve_is_refused_at_install(): void
    {
        $this->write('migrations.js', 'export const migrations = [];//'.str_repeat('x', \WebNubs\Laravel\Registry\AuthoringFiles::MAX_BYTES));

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js', ['migrations' => 'migrations.js'])]));

        $this->assertStringContainsString('migrations.js', $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function an_element_that_is_not_a_string_is_the_form_schema_gates_refusal(): void
    {
        // The gate says what is wrong with the schema itself; MODULE-043 is only about a
        // well-formed name the distribution does not supply.
        $this->write('authoring.js', 'export const customFields = {};');
        $this->write('form-schema.json', self::schemaJson(1, ['properties' => [
            'spot' => ['type' => 'string', 'x-grout' => ['label' => 'w.spot', 'field' => 'custom', 'element' => 7]],
        ]]));

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json', 'authoring' => self::AUTHORING])]));

        $this->assertStringNotContainsString('MODULE-043', $e->getMessage());
        $this->assertStringContainsString('/properties/spot/x-grout/element', $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function an_authoring_module_whose_bytes_do_not_match_is_refused(): void
    {
        $this->write('authoring.js', 'export const customFields = {};');

        $e = $this->refused(fn () => $this->installListed(
            [self::descriptor('@acme/w', 'w.js', ['authoring' => self::AUTHORING])],
            ['authoring.js' => 'sha256-'.base64_encode(hash('sha256', 'other bytes', true))],
        ));

        $this->assertInstanceOf(IntegrityMismatch::class, $e);
        $this->assertStringContainsString('AUTHORING-004', $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function the_installed_module_carries_the_tokens_its_element_manifest_declares(): void
    {
        // MODULE-031 and MODULE-032: the declarations come from the manifest's verified bytes,
        // once, kept to name, syntax and default, and only for syntaxes the spec knows.
        $this->write('custom-elements.json', json_encode([
            'schemaVersion' => '2.1.0',
            'modules' => [[
                'kind' => 'javascript-module',
                'path' => 'src/index.js',
                'declarations' => [[
                    'kind' => 'class',
                    'name' => 'WidgetClass',
                    'customElement' => true,
                    'cssProperties' => [
                        ['name' => '--a', 'syntax' => '<color>', 'default' => '#000', 'description' => 'A.'],
                        ['name' => '--b', 'syntax' => '<length>', 'default' => '8px'],
                        ['name' => '--c', 'syntax' => '<url>', 'default' => 'x'],
                        ['name' => 'd', 'syntax' => '<color>', 'default' => '#000'],
                    ],
                ]],
            ]],
        ]));

        $this->installListed([self::descriptor('@acme/w', 'w.js', ['elementManifest' => 'custom-elements.json'])]);

        $this->assertSame([
            ['name' => '--a', 'syntax' => '<color>', 'default' => '#000', 'description' => 'A.'],
            ['name' => '--b', 'syntax' => '<length>', 'default' => '8px'],
        ], InstalledModule::sole()->tokens);
    }

    #[Test]
    public function a_module_with_no_element_manifest_or_no_cssproperties_carries_no_tokens(): void
    {
        $this->write('custom-elements.json', self::elementManifest(['acme-hotspot-picker']));
        $this->installListed([self::descriptor('@acme/w', 'w.js', ['elementManifest' => 'custom-elements.json'])]);
        $this->assertNull(InstalledModule::sole()->tokens);

        $this->installListed([self::descriptor('@acme/w', 'w.js')]);
        $this->assertNull(InstalledModule::sole()->tokens);
    }

    #[Test]
    public function an_element_manifest_with_no_modules_array_is_refused(): void
    {
        $this->write('custom-elements.json', '{"schemaVersion":"1.0.0"}');

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js', ['elementManifest' => 'custom-elements.json'])]));

        $this->assertStringContainsString('custom-elements.json of widgets/w.js: MODULE-032 at (document root):', $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function different_bytes_at_a_files_digest_path_are_refused_and_the_module_placed_this_run_is_removed(): void
    {
        $catalog = $this->write('authoring/en.json', '{"a":"A"}');
        $planted = "{$this->privateRoot}/authoring/".self::hex($catalog).'/en.json';
        $this->write(basename($planted), '{"a":"someone else"}', dirname($planted));

        $e = $this->refused(fn () => $this->installListed([self::descriptor('@acme/w', 'w.js', ['catalogs' => ['en' => 'authoring/en.json']])]));

        $this->assertStringContainsString('never overwritten', $e->getMessage());
        $this->assertSame('{"a":"someone else"}', file_get_contents($planted));
        $this->assertSame([], self::entriesUnder($this->publicRoot));
        $this->assertSame(0, InstalledModule::count());
        $this->assertSame(0, InstalledModuleFile::count());
    }

    #[Test]
    public function reinstalling_identical_bytes_changes_no_mtime_in_the_authoring_root(): void
    {
        $this->write('form-schema.json', self::schemaJson(1));
        $this->write('authoring/en.json', '{"a":"A"}');
        $d = self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json', 'catalogs' => ['en' => 'authoring/en.json']]);
        $this->installListed([$d]);

        $files = array_values(array_filter(
            array_map(fn (string $p) => "{$this->privateRoot}/{$p}", self::entriesUnder($this->privateRoot)),
            'is_file',
        ));
        $this->assertCount(2, $files);
        $backdated = time() - 3600;
        foreach ($files as $f) {
            touch($f, $backdated);
        }

        $this->installListed([$d]);
        clearstatcache();

        foreach ($files as $f) {
            $this->assertSame($backdated, filemtime($f));
        }
        $this->assertSame(2, InstalledModuleFile::count());
    }

    #[Test]
    public function a_changed_schema_gets_a_new_digest_path_and_the_old_one_stays(): void
    {
        $v1 = $this->write('form-schema.json', self::schemaJson(1));
        $d = self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json']);
        $this->installListed([$d]);
        $old = "{$this->privateRoot}/authoring/".self::hex($v1).'/form-schema.json';

        $v2 = $this->write('form-schema.json', self::schemaJson(2));
        $this->installListed([$d]);

        $this->assertSame($v1, file_get_contents($old));
        $this->assertSame(self::hex($v2).'/form-schema.json', InstalledModuleFile::sole()->stored_path);
        $this->assertSame(2, InstalledModule::sole()->config_version);
    }

    #[Test]
    public function a_distribution_built_by_hand_with_two_catalogs_for_one_locale_is_refused(): void
    {
        // A Descriptor cannot say this, but a reader builds a Distribution, so the installer holds the line.
        $dm = FolderReader::trust($this->source, \WebNubs\Laravel\Registry\Distribution\Descriptor::fromJson(json_encode(self::descriptor())))->modules[0];
        $file = fn (string $path) => new \WebNubs\Laravel\Registry\Distribution\DistributionFile(\WebNubs\Laravel\Registry\FileRole::Catalog, 'en', $path, '{}', null);
        $bad = new \WebNubs\Laravel\Registry\Distribution\DistributionModule($dm->descriptor, $dm->moduleBytes, null, [$file('a.json'), $file('b.json')], 'hand');

        $e = $this->refused(fn () => $this->installer()->install(new Distribution([$bad])));

        $this->assertStringContainsString('more than one catalog for locale "en"', $e->getMessage());
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_distribution_built_by_hand_with_an_unsafe_locale_is_refused(): void
    {
        $dm = FolderReader::trust($this->source, \WebNubs\Laravel\Registry\Distribution\Descriptor::fromJson(json_encode(self::descriptor())))->modules[0];
        $file = new \WebNubs\Laravel\Registry\Distribution\DistributionFile(\WebNubs\Laravel\Registry\FileRole::Catalog, '../../x', 'a.json', '{}', null);
        $bad = new \WebNubs\Laravel\Registry\Distribution\DistributionModule($dm->descriptor, $dm->moduleBytes, null, [$file], 'hand');

        $e = $this->refused(fn () => $this->installer()->install(new Distribution([$bad])));

        $this->assertStringContainsString('locale "../../x"', $e->getMessage());
        $this->assertNothingInstalled();
    }
}
