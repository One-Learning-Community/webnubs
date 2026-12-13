<?php

namespace Tests\Feature\Grout\Conformance;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Registry\FormSchemaGate;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Placement\PlacementFactory;

/**
 * `grout:conformance:install` (D-02): the tier's install request, translated into this host's
 * Distribution and handed to the container's Installer, the service `webnubs:install` uses.
 *
 * The requests mirror packages/conformance/src/host-tier/cases.js INSTALL_CASES: data: URLs
 * carrying module bytes and base64 SRI digests, which the adapter translates to this host's hex
 * form and nothing else. Every install runs against scratch roots in a rolled-back transaction,
 * so nothing reaches the install record or the served trees.
 */
class InstallAdapterTest extends TestCase
{
    use RefreshDatabase;

    private const MODULE = "export class W extends HTMLElement {}\ncustomElements.define(\"g-w\", W);\n";

    private const SECOND = "export class V extends HTMLElement {}\ncustomElements.define(\"g-v\", V);\n";

    private const RECORDS = 'export const records = [{version: 2, changelog: "Renamed.", migrate: (c) => c}];';

    /** @var array<string, list<string>> */
    private array $treesBefore;

    protected function setUp(): void
    {
        parent::setUp();

        config(['grout.conformance.enabled' => true]);
        $this->treesBefore = $this->trees();
    }

    #[Test]
    public function a_module_whose_digest_matches_is_installed(): void
    {
        [$status, $answer] = $this->adapter(['modules' => [self::module('grout-case-alpha', self::MODULE, self::sri(self::MODULE))], 'supplied' => ['lit']]);

        $this->assertSame(0, $status);
        $this->assertEquals((object) ['outcome' => 'installed'], $answer);
        $this->assertNothingPersisted();
    }

    #[Test]
    public function a_planted_mismatch_is_rejected_with_the_installers_own_report(): void
    {
        [$status, $answer] = $this->adapter(['modules' => [self::module('grout-case-beta', self::MODULE, 'sha384-bm90LXRoZS1kaWdlc3Qtb2YtdGhlc2UtYnl0ZXM=')]]);

        $this->assertSame(0, $status);
        $this->assertSame('rejected', $answer->outcome);
        $this->assertStringContainsString('Content hash mismatch for "widgets/grout-case-beta.js"', $answer->report);
        $this->assertNothingPersisted();
    }

    #[Test]
    public function an_unimplemented_algorithm_and_a_malformed_value_are_rejected_by_the_hosts_parser(): void
    {
        [, $md5] = $this->adapter(['modules' => [self::module('grout-case-gamma', self::MODULE, 'md5-YWJjZA==')]]);
        $this->assertSame('rejected', $md5->outcome);
        $this->assertStringContainsString('"md5" is not implemented', $md5->report);

        $bare = base64_encode(hash('sha384', self::MODULE, true));
        [, $malformed] = $this->adapter(['modules' => [self::module('grout-case-delta', self::MODULE, $bare)]]);
        $this->assertSame('rejected', $malformed->outcome);
        $this->assertStringContainsString('names no algorithm', $malformed->report);

        $this->assertNothingPersisted();
    }

    #[Test]
    public function a_records_entry_point_is_installed_as_the_widgets_migrations_file_and_verified(): void
    {
        [$status, $answer] = $this->adapter(['modules' => [
            self::module('grout-case-epsilon', self::MODULE, self::sri(self::MODULE)) + ['role' => 'widget-module'],
            self::module('grout-case-epsilon-records', self::RECORDS, self::sri(self::MODULE)) + ['role' => 'migration-records'],
        ]]);

        $this->assertSame(0, $status);
        $this->assertSame('rejected', $answer->outcome);
        $this->assertStringContainsString('MIGRATE-010', $answer->report);

        // The same pair with the records' own digest installs: the role mapping is a translation.
        [, $good] = $this->adapter(['modules' => [
            self::module('grout-case-epsilon', self::MODULE, self::sri(self::MODULE)) + ['role' => 'widget-module'],
            self::module('grout-case-epsilon-records', self::RECORDS, self::sri(self::RECORDS)) + ['role' => 'migration-records'],
        ]]);
        $this->assertSame('installed', $good->outcome);
        $this->assertNothingPersisted();
    }

    #[Test]
    public function two_modules_from_one_origin_are_verified_each_on_its_own_bytes(): void
    {
        [, $answer] = $this->adapter(['modules' => [
            self::module('grout-case-zeta', self::MODULE, self::sri(self::MODULE)) + ['servedFrom' => 'https://cdn.example.invalid'],
            self::module('grout-case-eta', self::SECOND, self::sri(self::MODULE)) + ['servedFrom' => 'https://cdn.example.invalid'],
        ], 'supplied' => ['lit']]);

        $this->assertSame('rejected', $answer->outcome);
        $this->assertStringContainsString('widgets/grout-case-eta.js', $answer->report);
        $this->assertNothingPersisted();
    }

    #[Test]
    public function it_installs_through_the_containers_installer(): void
    {
        $calls = 0;
        $this->app->bind(Installer::class, function ($app) use (&$calls) {
            $calls++;

            return new Installer(
                $app->make(PlacementFactory::class),
                $app->make(FormSchemaGate::class),
                config('webnubs.registry'),
            );
        });

        [$status, $answer] = $this->adapter(['modules' => [self::module('grout-case-alpha', self::MODULE, self::sri(self::MODULE))]]);

        $this->assertSame(0, $status);
        $this->assertSame('installed', $answer->outcome);
        $this->assertSame(1, $calls, 'the adapter did not resolve Installer from the container');
        $this->assertNothingPersisted();
    }

    #[Test]
    public function a_module_is_named_for_its_id_and_an_id_that_cannot_be_a_name_is_rejected(): void
    {
        [, $upper] = $this->adapter(['modules' => [self::module('Grout-Case-Alpha', self::MODULE, self::sri(self::MODULE))]]);
        $this->assertSame('installed', $upper->outcome, 'the name is lowercased');

        foreach (['has space', '../up', 'a/b', ''] as $id) {
            [$status, $answer] = $this->adapter(['modules' => [self::module($id, self::MODULE, self::sri(self::MODULE))]]);
            $this->assertSame(0, $status, $id);
            $this->assertSame('rejected', $answer->outcome, $id);
        }
        $this->assertNothingPersisted();
    }

    #[Test]
    public function malformed_input_exits_non_zero(): void
    {
        foreach (['{nope', '[]', '{"modules": 7}', '{"modules": [{"id": "x", "url": "https://example.invalid/x.js", "integrity": "sha256-00"}]}'] as $raw) {
            $this->app->instance('grout.conformance.stdin', fn () => $raw);
            $this->assertNotSame(0, Artisan::call('grout:conformance:install'), $raw);
        }
        $this->assertNothingPersisted();
    }

    /** @return array{0: int, 1: object} */
    private function adapter(array $request): array
    {
        $json = json_encode($request, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $this->app->instance('grout.conformance.stdin', fn () => $json);
        $status = Artisan::call('grout:conformance:install');

        return [$status, json_decode(Artisan::output(), false, flags: JSON_THROW_ON_ERROR)];
    }

    /** @return array{id: string, url: string, integrity: string} */
    private static function module(string $id, string $source, string $integrity): array
    {
        return ['id' => $id, 'url' => 'data:text/javascript;base64,'.base64_encode($source), 'integrity' => $integrity];
    }

    private static function sri(string $source): string
    {
        return 'sha384-'.base64_encode(hash('sha384', $source, true));
    }

    private function assertNothingPersisted(): void
    {
        $this->assertSame(0, DB::table('webnubs_installed_modules')->count());
        $this->assertSame(0, DB::table('webnubs_installed_module_files')->count());
        $this->assertSame($this->treesBefore, $this->trees(), 'a file appeared under a real served, authoring or staging tree');
        $this->assertSame([], glob(storage_path('app/grout/conformance-scratch/*')) ?: [], 'a scratch directory was left behind');
    }

    /** @return array<string, list<string>> */
    private function trees(): array
    {
        $list = function (string $dir): array {
            if (! is_dir($dir)) {
                return [];
            }
            $files = [];
            foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS)) as $file) {
                $files[] = $file->getPathname();
            }
            sort($files);

            return $files;
        };

        return [
            'widgets' => $list(public_path(config('webnubs.registry.module_prefix').'/'.config('webnubs.registry.widgets_dir'))),
            'authoring' => $list((string) config('filesystems.disks.grout_authoring.root')),
            'staging' => $list((string) config('webnubs.registry.staging')),
        ];
    }
}
