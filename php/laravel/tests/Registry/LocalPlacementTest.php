<?php

namespace Tests\Registry;

use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Registry\Placement\LocalPlacement;
use WebNubs\Laravel\Registry\Placement\PlacementFactory;
use WebNubs\Laravel\Support\Filesystems;

/** Placement on a local disk: staged outside the root, re-hashed, hard-linked, never overwritten. */
final class LocalPlacementTest extends PackageTestCase
{
    private string $base;

    private string $root;

    private string $staging;

    protected function setUp(): void
    {
        parent::setUp();

        $this->base = sys_get_temp_dir().'/webnubs-place-'.bin2hex(random_bytes(4));
        $this->root = "{$this->base}/root";
        $this->staging = "{$this->base}/staging";
        File::ensureDirectoryExists($this->root);
    }

    protected function tearDown(): void
    {
        if (is_dir($this->staging)) {
            chmod($this->staging, 0o755);
        }
        File::deleteDirectory($this->base);

        parent::tearDown();
    }

    private function placement(): LocalPlacement
    {
        return new LocalPlacement($this->root, $this->staging);
    }

    private function putBytes(string $path, string $bytes, ?array &$created = null): void
    {
        $created ??= [];
        $this->placement()->put($path, $bytes, hash('sha256', $bytes), $created);
    }

    #[Test]
    public function it_puts_the_bytes_at_the_path_and_remembers_what_it_created(): void
    {
        $created = [];
        $this->putBytes('widgets/abc/x.js', 'export const x = 1;', $created);

        $this->assertSame('export const x = 1;', file_get_contents("{$this->root}/widgets/abc/x.js"));
        $this->assertSame(["{$this->root}/widgets/abc/x.js"], $created['files']);
        $this->assertSame(["{$this->root}/widgets", "{$this->root}/widgets/abc"], $created['dirs']);
        $this->assertSame([], self::entries($this->staging), 'nothing is left in staging');
    }

    #[Test]
    public function identical_bytes_already_there_are_a_no_op_and_touch_nothing(): void
    {
        $this->putBytes('a/x.js', 'one', $first);
        $backdated = time() - 3600;
        touch("{$this->root}/a/x.js", $backdated);

        $created = [];
        $this->putBytes('a/x.js', 'one', $created);
        clearstatcache();

        $this->assertSame([], $created);
        $this->assertSame($backdated, filemtime("{$this->root}/a/x.js"));
    }

    #[Test]
    public function different_bytes_at_an_existing_name_are_refused_citing_envelope_015(): void
    {
        $this->putBytes('a/x.js', 'one', $first);

        try {
            $this->putBytes('a/x.js', 'two', $created);
            $this->fail('expected a refusal');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('ENVELOPE-015', $e->getMessage());
            $this->assertStringContainsString('never overwritten', $e->getMessage());
        }

        $this->assertSame('one', file_get_contents("{$this->root}/a/x.js"));
    }

    #[Test]
    public function a_symlink_at_the_name_is_refused_even_if_it_points_at_the_same_bytes(): void
    {
        File::ensureDirectoryExists("{$this->root}/a");
        file_put_contents("{$this->base}/same.js", 'one');
        symlink("{$this->base}/same.js", "{$this->root}/a/x.js");

        $this->expectException(InstallRefused::class);
        $this->expectExceptionMessage('not a regular file');
        $this->putBytes('a/x.js', 'one', $created);
    }

    #[Test]
    public function remove_deletes_what_was_created_and_the_directories_it_made_but_nothing_else(): void
    {
        File::ensureDirectoryExists("{$this->root}/widgets");
        file_put_contents("{$this->root}/widgets/keep.js", 'kept');
        $this->putBytes('widgets/old/y.js', 'old', $earlier);

        $created = [];
        $this->putBytes('widgets/new/x.js', 'new', $created);
        $this->putBytes('widgets/old/y.js', 'old', $created);
        $this->placement()->remove($created);

        $this->assertSame(['widgets', 'widgets/keep.js', 'widgets/old', 'widgets/old/y.js'], self::entries($this->root));
    }

    #[Test]
    public function an_unwritable_staging_directory_refuses_and_leaves_the_root_empty(): void
    {
        File::ensureDirectoryExists($this->staging);
        chmod($this->staging, 0o555);
        if (is_writable($this->staging)) {
            $this->markTestSkipped('This user can write to a read-only directory.');
        }

        try {
            $this->putBytes('widgets/abc/x.js', 'one', $created);
            $this->fail('expected a refusal');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('staging', $e->getMessage());
        }

        $this->assertSame([], self::entries($this->root));
    }

    #[Test]
    public function the_filesystem_check_tells_devices_apart(): void
    {
        $this->assertTrue(Filesystems::same(sys_get_temp_dir(), sys_get_temp_dir()));
        $this->assertFalse(Filesystems::same(sys_get_temp_dir(), '/dev'));
        $this->assertFalse(Filesystems::same(sys_get_temp_dir(), '/no/such/dir'));
    }

    #[Test]
    public function the_factory_roots_a_local_disk_at_its_root_plus_the_prefix(): void
    {
        config(['filesystems.disks.wn' => ['driver' => 'local', 'root' => $this->root]]);

        $placement = (new PlacementFactory)->for('wn', 'grout', $this->staging);
        $created = [];
        $placement->put('widgets/abc/x.js', 'one', hash('sha256', 'one'), $created);

        $this->assertInstanceOf(LocalPlacement::class, $placement);
        $this->assertFileExists("{$this->root}/grout/widgets/abc/x.js");
    }

    /** @return list<string> */
    private static function entries(string $dir): array
    {
        if (! is_dir($dir)) {
            return [];
        }
        $out = [];
        foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS), \RecursiveIteratorIterator::SELF_FIRST) as $path => $_) {
            $out[] = substr($path, strlen($dir) + 1);
        }
        sort($out);

        return $out;
    }

    #[Test]
    public function forget_unlinks_the_file_and_the_directories_it_leaves_empty_but_never_the_root(): void
    {
        File::ensureDirectoryExists($this->staging);
        $placement = new LocalPlacement($this->root, $this->staging);
        $created = [];
        $placement->put('widgets/abc/x.js', 'one', hash('sha256', 'one'), $created);
        $placement->put('widgets/def/y.js', 'two', hash('sha256', 'two'), $created);

        $placement->forget('widgets/abc/x.js');

        $this->assertFileDoesNotExist("{$this->root}/widgets/abc/x.js");
        $this->assertDirectoryDoesNotExist("{$this->root}/widgets/abc");
        $this->assertFileExists("{$this->root}/widgets/def/y.js", 'a sibling is untouched');

        $placement->forget('widgets/def/y.js');
        $this->assertDirectoryDoesNotExist("{$this->root}/widgets");
        $this->assertDirectoryExists($this->root);
    }

    #[Test]
    public function forget_of_a_missing_file_or_a_path_that_climbs_out_is_a_no_op(): void
    {
        File::ensureDirectoryExists($this->staging);
        file_put_contents("{$this->base}/outside.txt", 'keep');
        $placement = new LocalPlacement($this->root, $this->staging);

        $placement->forget('widgets/none/x.js');
        $placement->forget('../outside.txt');

        $this->assertFileExists("{$this->base}/outside.txt");
    }
}
