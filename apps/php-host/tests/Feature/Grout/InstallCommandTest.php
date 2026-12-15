<?php

namespace Tests\Feature\Grout;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

class InstallCommandTest extends TestCase
{
    use RefreshDatabase;

    private string $source;

    private string $publicRoot;

    /** Where the host serves modules: the public disk's root plus the `grout` prefix. */
    private string $served;

    private string $staging;

    private string $authoring;

    protected function setUp(): void
    {
        parent::setUp();

        $base = sys_get_temp_dir().'/grout-install-'.bin2hex(random_bytes(4));
        $this->source = "{$base}/source";
        $this->publicRoot = "{$base}/public";
        $this->served = "{$this->publicRoot}/grout";
        $this->staging = "{$base}/staging";
        $this->authoring = "{$base}/authoring";
        File::ensureDirectoryExists($this->source);

        file_put_contents("{$this->source}/alpha.js", 'export const alpha = 1;');
        file_put_contents("{$this->source}/beta.js", 'export const beta = 2;');

        // Only the roots move. The module prefix stays what config/webnubs.php sets, `grout`, so
        // these tests pin the layout the host has always had: public/grout/widgets/<hex16>/<file>.
        config([
            'filesystems.disks.grout_public.root' => $this->publicRoot,
            'filesystems.disks.grout_authoring.root' => $this->authoring,
            'webnubs.registry.staging' => $this->staging,
        ]);
    }

    protected function tearDown(): void
    {
        if (is_dir($this->staging)) {
            chmod($this->staging, 0o755);
        }
        File::deleteDirectory(dirname($this->source));

        parent::tearDown();
    }

    #[Test]
    public function it_refuses_to_run_without_a_manifest_or_an_explicit_trust_flag(): void
    {
        $this->artisan('webnubs:install', ['from' => $this->source])->assertFailed();

        $this->assertDatabaseCount('webnubs_installed_modules', 0);
    }

    #[Test]
    public function trust_on_first_install_records_digests(): void
    {
        $this->trustInstall();

        $alpha = InstalledModule::firstWhere('path', 'widgets/alpha.js');
        $this->assertSame('sha256-'.hash('sha256', 'export const alpha = 1;'), (string) $alpha->integrity);

        // D-01: each module lands at widgets/<hex16>/<file>; the logical path is never written.
        foreach (['alpha.js', 'beta.js'] as $file) {
            $served = Installer::servedPath("widgets/{$file}", hash_file('sha256', "{$this->source}/{$file}"));
            $this->assertSame($served, InstalledModule::firstWhere('path', "widgets/{$file}")->served_path);
            $this->assertFileEquals("{$this->source}/{$file}", "{$this->served}/{$served}");
            $this->assertFileDoesNotExist("{$this->served}/widgets/{$file}");
        }
    }

    #[Test]
    public function it_installs_modules_whose_hashes_match_the_manifest(): void
    {
        $this->artisan('webnubs:install', [
            'from' => $this->source,
            '--manifest' => $this->manifest(['alpha.js' => 'sha256', 'beta.js' => 'sha512']),
        ])->assertSuccessful();

        $this->assertDatabaseCount('webnubs_installed_modules', 2);
        // The directory is always named from sha256, whatever algorithm the manifest pins.
        foreach (['alpha.js', 'beta.js'] as $file) {
            $served = $this->servedPathOf($file);
            $this->assertSame($served, InstalledModule::firstWhere('path', "widgets/{$file}")->served_path);
            $this->assertFileEquals("{$this->source}/{$file}", "{$this->served}/{$served}");
        }
        $this->assertFileDoesNotExist("{$this->served}/widgets/alpha.js");
    }

    #[Test]
    public function temp_copies_are_staged_outside_the_web_root(): void
    {
        // With the staging directory unwritable, an install that staged anywhere under public/
        // would still succeed. It must refuse, and leave public/ exactly as it was: empty.
        File::ensureDirectoryExists($this->staging);
        chmod($this->staging, 0o555);

        $this->artisan('webnubs:install', $this->trustArgs('alpha.js'))
            ->assertFailed();

        $this->assertDatabaseCount('webnubs_installed_modules', 0);
        $this->assertSame([], self::entriesUnder($this->served));
    }

    #[Test]
    public function a_successful_install_leaves_nothing_in_staging_and_only_final_files_in_public(): void
    {
        $this->trustInstall();

        $this->assertSame([], File::allFiles($this->staging, true));
        $this->assertEqualsCanonicalizing(
            [$this->servedPathOf('alpha.js'), $this->servedPathOf('beta.js')],
            array_map(fn ($f) => 'widgets/'.$f->getRelativePathname(), File::allFiles("{$this->served}/widgets", true)),
        );
    }

    #[Test]
    public function reinstalling_identical_bytes_touches_nothing(): void
    {
        $this->trustInstall();
        $served = "{$this->served}/{$this->servedPathOf('alpha.js')}";
        $backdated = time() - 3600;
        touch($served, $backdated);

        $this->trustInstall();
        clearstatcache();

        $this->assertSame($backdated, filemtime($served));
        $this->assertSame($this->servedPathOf('alpha.js'), InstalledModule::firstWhere('path', 'widgets/alpha.js')->served_path);
        $this->assertSame([basename($served)], $this->filesIn(dirname($served)));
    }

    #[Test]
    public function new_bytes_for_the_same_logical_path_get_a_new_url_and_the_old_bytes_stay(): void
    {
        // ENVELOPE-015: the bytes at a URL never change. New bytes get a new URL.
        $this->trustInstall();
        $v1 = $this->servedPathOf('alpha.js');
        $v1Digest = hash_file('sha256', "{$this->source}/alpha.js");

        file_put_contents("{$this->source}/alpha.js", 'export const alpha = 2;');
        $this->trustInstall();
        $v2 = $this->servedPathOf('alpha.js');

        $row = InstalledModule::current()->firstWhere('path', 'widgets/alpha.js');
        $this->assertSame(2, InstalledModule::where('path', 'widgets/alpha.js')->count(), 'the update is a second version');
        $this->assertNotSame($v1, $v2);
        $this->assertSame($v2, $row->served_path);
        $this->assertSame('sha256-'.hash('sha256', 'export const alpha = 2;'), (string) $row->integrity);
        $this->assertSame($v1Digest, hash_file('sha256', "{$this->served}/{$v1}"));
        $this->assertFileEquals("{$this->source}/alpha.js", "{$this->served}/{$v2}");
    }

    #[Test]
    public function different_bytes_already_at_a_digest_path_are_refused(): void
    {
        $planted = $this->plant('alpha.js', 'export const alpha = "someone else";');

        $this->artisan('webnubs:install', ['from' => $this->source, '--manifest' => $this->manifest(['alpha.js' => 'sha256', 'beta.js' => 'sha256'])])
            ->expectsOutputToContain('never overwritten')
            ->assertFailed();

        $this->assertDatabaseCount('webnubs_installed_modules', 0);
        $this->assertSame('export const alpha = "someone else";', file_get_contents($planted));
    }

    #[Test]
    public function a_refusal_partway_through_removes_only_what_this_run_created(): void
    {
        $planted = $this->plant('beta.js', 'export const beta = "someone else";');

        $this->artisan('webnubs:install', ['from' => $this->source, '--manifest' => $this->manifest(['alpha.js' => 'sha256', 'beta.js' => 'sha256'])])
            ->expectsOutputToContain('never overwritten')
            ->assertFailed();

        $alpha = "{$this->served}/{$this->servedPathOf('alpha.js')}";
        $this->assertFileDoesNotExist($alpha);
        $this->assertDirectoryDoesNotExist(dirname($alpha));
        $this->assertSame('export const beta = "someone else";', file_get_contents($planted));
        $this->assertDatabaseCount('webnubs_installed_modules', 0);
    }

    #[Test]
    public function a_mismatch_on_any_module_installs_none_of_them(): void
    {
        // INTEGRITY-001 is "before install" for the whole set; INTEGRITY-002 rejects the mismatch.
        $manifest = $this->manifest(['alpha.js' => 'sha256', 'beta.js' => 'sha256']);
        file_put_contents("{$this->source}/beta.js", 'export const beta = 3;');

        $this->artisan('webnubs:install', ['from' => $this->source, '--manifest' => $manifest])
            ->expectsOutputToContain('mismatch')
            ->assertFailed();

        $this->assertDatabaseCount('webnubs_installed_modules', 0);
        $this->assertSame([], is_dir("{$this->served}/widgets") ? File::allFiles("{$this->served}/widgets", true) : []);
    }

    #[Test]
    public function it_refuses_an_unimplemented_hash_algorithm(): void
    {
        // INTEGRITY-003, as the listed manifest's own rule names it (INTEGRITY-014)
        $manifest = "{$this->source}/../manifest.json";
        file_put_contents($manifest, json_encode(['modules' => [
            $this->entry('alpha.js', 'md5-'.md5('export const alpha = 1;')),
        ]]));

        $this->artisan('webnubs:install', ['from' => $this->source, '--manifest' => $manifest])
            ->expectsOutputToContain('INTEGRITY-014')
            ->assertFailed();

        $this->assertDatabaseCount('webnubs_installed_modules', 0);
    }

    #[Test]
    public function it_refuses_a_path_that_escapes_the_widgets_directory(): void
    {
        $manifest = "{$this->source}/../manifest.json";
        file_put_contents($manifest, json_encode(['modules' => [
            $this->entry('../alpha.js', 'sha256-'.hash('sha256', 'export const alpha = 1;')),
        ]]));

        $this->artisan('webnubs:install', ['from' => $this->source, '--manifest' => $manifest])->assertFailed();

        $this->assertDatabaseCount('webnubs_installed_modules', 0);
    }

    #[Test]
    public function the_exported_manifest_verifies_the_next_install(): void
    {
        $this->trustInstall();

        Artisan::call('webnubs:manifest');
        $exported = "{$this->source}/../exported.json";
        file_put_contents($exported, Artisan::output());

        $this->artisan('webnubs:install', ['from' => $this->source, '--manifest' => $exported])
            ->expectsOutputToContain('verified')
            ->assertSuccessful();
    }

    #[Test]
    public function a_per_path_export_verifies_a_reinstall_of_just_that_module(): void
    {
        $this->trustInstall();

        $this->assertSame(0, Artisan::call('webnubs:manifest', ['paths' => ['widgets/alpha.js']]));
        $output = Artisan::output();
        $this->assertSame(['modules' => [[
            'descriptorVersion' => 1,
            'name' => 'alpha',
            'title' => 'Alpha',
            'module' => [
                'path' => 'alpha.js',
                'integrity' => 'sha256-'.base64_encode(hash('sha256', 'export const alpha = 1;', true)),
            ],
            'externals' => [],
        ]]], json_decode($output, true));

        $alphaOnly = $this->alphaOnlyDir();
        $exported = dirname($this->source).'/alpha-manifest.json';
        file_put_contents($exported, $output);

        $this->artisan('webnubs:install', ['from' => $alphaOnly, '--manifest' => $exported])
            ->expectsOutputToContain('verified')
            ->assertSuccessful();
    }

    #[Test]
    public function naming_a_path_that_is_not_installed_is_an_error_and_prints_no_manifest(): void
    {
        $this->trustInstall();

        $this->artisan('webnubs:manifest', ['paths' => ['widgets/alpha.js', 'widgets/nope.js']])
            ->expectsOutputToContain('widgets/nope.js')
            ->doesntExpectOutputToContain('"modules"')
            ->assertFailed();
    }

    #[Test]
    public function the_whole_record_export_is_still_refused_for_a_directory_holding_part_of_it(): void
    {
        // The installer's fail-closed check: a manifest naming a module that is not
        // present must be refused. This fix must never trade that away.
        $this->trustInstall();

        Artisan::call('webnubs:manifest');
        $exported = dirname($this->source).'/whole-record.json';
        file_put_contents($exported, Artisan::output());

        $this->artisan('webnubs:install', ['from' => $this->alphaOnlyDir(), '--manifest' => $exported])
            ->expectsOutputToContain('there is no file at')
            ->assertFailed();

        $this->assertDatabaseCount('webnubs_installed_modules', 2);
    }

    /** Trust-install both modules, each from the folder with the flags that describe it. */
    private function trustInstall(): void
    {
        foreach (['alpha.js', 'beta.js'] as $file) {
            $this->artisan('webnubs:install', $this->trustArgs($file))->assertSuccessful();
        }
    }

    /** @return array<string, mixed> the flags that describe `$file` for a folder with no grout.json */
    private function trustArgs(string $file): array
    {
        $name = basename($file, '.js');

        return [
            'from' => $this->source,
            '--trust-on-first-install' => true,
            '--name' => $name,
            '--title' => ucfirst($name),
            '--module' => $file,
        ];
    }

    /** Where the CURRENT source bytes of $file are served. */
    private function servedPathOf(string $file): string
    {
        return Installer::servedPath("widgets/{$file}", hash_file('sha256', "{$this->source}/{$file}"));
    }

    /** Put other bytes at the digest path the current source of $file would be served from. */
    private function plant(string $file, string $bytes): string
    {
        $path = "{$this->served}/{$this->servedPathOf($file)}";
        File::ensureDirectoryExists(dirname($path));
        file_put_contents($path, $bytes);

        return $path;
    }

    /** @return list<string> every file and directory under $dir, relative, dotfiles included */
    public static function entriesUnder(string $dir): array
    {
        if (! is_dir($dir)) {
            return [];
        }
        $entries = [];
        $it = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::SELF_FIRST,
        );
        foreach ($it as $path => $info) {
            $entries[] = substr($path, strlen($dir) + 1);
        }
        sort($entries);

        return $entries;
    }

    /** @return list<string> */
    private function filesIn(string $dir): array
    {
        return array_values(array_diff(scandir($dir), ['.', '..']));
    }

    /** A sibling of the source dir, holding only a copy of alpha.js; removed by tearDown. */
    private function alphaOnlyDir(): string
    {
        $dir = dirname($this->source).'/alpha-only';
        File::ensureDirectoryExists($dir);
        copy("{$this->source}/alpha.js", "{$dir}/alpha.js");

        return $dir;
    }

    /** One listed manifest entry for the module file `$file`, pinned by `$integrity`. */
    private function entry(string $file, string $integrity): array
    {
        return [
            'descriptorVersion' => 1,
            'name' => basename($file, '.js'),
            'title' => ucfirst(basename($file, '.js')),
            'module' => ['path' => $file, 'integrity' => $integrity],
            'externals' => [],
        ];
    }

    /** @param array<string, string> $files filename => algorithm */
    private function manifest(array $files): string
    {
        $path = "{$this->source}/../manifest.json";
        file_put_contents($path, json_encode(['modules' => array_map(
            fn (string $file, string $algo) => $this->entry($file, "{$algo}-".hash_file($algo, "{$this->source}/{$file}")),
            array_keys($files),
            $files,
        )]));

        return $path;
    }
}
