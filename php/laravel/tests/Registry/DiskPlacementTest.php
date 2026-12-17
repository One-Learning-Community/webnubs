<?php

namespace Tests\Registry;

use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\Storage;
use League\Flysystem\Filesystem;
use League\Flysystem\InMemory\InMemoryFilesystemAdapter;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Registry\Placement\DiskPlacement;
use WebNubs\Laravel\Registry\Placement\PlacementFactory;

/** Placement on any Laravel disk: written, read back, never replacing a name. */
final class DiskPlacementTest extends PackageTestCase
{
    use InstallsDistributions;

    private function disk(): FilesystemAdapter
    {
        $this->useMemoryDisk('mem');

        return Storage::disk('mem');
    }

    private function place(DiskPlacement $placement, string $path, string $bytes, array &$created): void
    {
        $placement->put($path, $bytes, hash('sha256', $bytes), $created);
    }

    #[Test]
    public function places_new_bytes_and_reads_them_back(): void
    {
        $disk = $this->disk();
        $created = [];
        $this->place(new DiskPlacement($disk, 'grout'), 'widgets/abc/x.js', 'one', $created);

        $this->assertSame('one', $disk->get('grout/widgets/abc/x.js'));
        $this->assertSame(['grout/widgets/abc/x.js'], $created['objects']);
    }

    #[Test]
    public function an_empty_prefix_means_no_leading_slash(): void
    {
        $disk = $this->disk();
        $created = [];
        $this->place(new DiskPlacement($disk, ''), 'x.js', 'one', $created);

        $this->assertSame(['x.js'], $disk->allFiles());
    }

    #[Test]
    public function identical_bytes_already_there_are_a_no_op_and_not_in_created(): void
    {
        $disk = $this->disk();
        $disk->put('p/x.js', 'one');
        $created = [];
        $this->place(new DiskPlacement($disk, 'p'), 'x.js', 'one', $created);

        $this->assertSame([], $created);
        $this->assertSame('one', $disk->get('p/x.js'));
    }

    #[Test]
    public function different_bytes_already_there_are_refused_citing_ENVELOPE_015(): void
    {
        $disk = $this->disk();
        $disk->put('p/x.js', 'old');
        $created = [];

        try {
            $this->place(new DiskPlacement($disk, 'p'), 'x.js', 'new', $created);
            $this->fail('expected a refusal');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('ENVELOPE-015', $e->getMessage());
        }
        $this->assertSame('old', $disk->get('p/x.js'));
        $this->assertSame([], $created);
    }

    #[Test]
    public function a_write_that_reads_back_wrong_is_removed_and_refused(): void
    {
        // A decorating adapter that flips the bytes on read.
        $inner = new InMemoryFilesystemAdapter;
        $bad = new class($inner) implements \League\Flysystem\FilesystemAdapter
        {
            public function __construct(private readonly InMemoryFilesystemAdapter $i) {}

            public function fileExists(string $path): bool { return $this->i->fileExists($path); }
            public function directoryExists(string $path): bool { return $this->i->directoryExists($path); }
            public function write(string $path, string $contents, \League\Flysystem\Config $config): void { $this->i->write($path, $contents, $config); }
            public function writeStream(string $path, $contents, \League\Flysystem\Config $config): void { $this->i->writeStream($path, $contents, $config); }
            public function read(string $path): string { return $this->i->read($path).'!'; }
            public function readStream(string $path) { $s = fopen('php://memory', 'r+'); fwrite($s, $this->read($path)); rewind($s); return $s; }
            public function delete(string $path): void { $this->i->delete($path); }
            public function deleteDirectory(string $path): void { $this->i->deleteDirectory($path); }
            public function createDirectory(string $path, \League\Flysystem\Config $config): void { $this->i->createDirectory($path, $config); }
            public function setVisibility(string $path, string $visibility): void { $this->i->setVisibility($path, $visibility); }
            public function visibility(string $path): \League\Flysystem\FileAttributes { return $this->i->visibility($path); }
            public function mimeType(string $path): \League\Flysystem\FileAttributes { return $this->i->mimeType($path); }
            public function lastModified(string $path): \League\Flysystem\FileAttributes { return $this->i->lastModified($path); }
            public function fileSize(string $path): \League\Flysystem\FileAttributes { return $this->i->fileSize($path); }
            public function listContents(string $path, bool $deep): iterable { return $this->i->listContents($path, $deep); }
            public function move(string $source, string $destination, \League\Flysystem\Config $config): void { $this->i->move($source, $destination, $config); }
            public function copy(string $source, string $destination, \League\Flysystem\Config $config): void { $this->i->copy($source, $destination, $config); }
        };
        $disk = new FilesystemAdapter(new Filesystem($bad), $bad, []);
        $created = [];

        try {
            $this->place(new DiskPlacement($disk, 'p'), 'x.js', 'one', $created);
            $this->fail('expected a refusal');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('did not read back', $e->getMessage());
        }
        $this->assertFalse($inner->fileExists('p/x.js'), 'the bad object was removed');
        $this->assertSame([], $created['objects']);
    }

    #[Test]
    public function a_failure_after_two_writes_removes_only_those_two(): void
    {
        $disk = $this->disk();
        $disk->put('p/keep.js', 'kept');
        $placement = new DiskPlacement($disk, 'p');
        $created = [];

        $this->place($placement, 'a.js', 'a', $created);
        $this->place($placement, 'keep.js', 'kept', $created);
        $this->place($placement, 'b.js', 'b', $created);
        try {
            $this->place($placement, 'keep.js', 'different', $created);
            $this->fail('expected a refusal');
        } catch (InstallRefused) {
            $placement->remove($created);
        }

        $this->assertSame(['p/keep.js'], $disk->allFiles());
        $this->assertSame('kept', $disk->get('p/keep.js'));
    }

    #[Test]
    public function a_disk_that_throws_on_write_is_a_refusal_and_keeps_created(): void
    {
        $disk = \Mockery::mock(FilesystemAdapter::class);
        $disk->shouldReceive('exists')->andReturn(false);
        $disk->shouldReceive('put')->andThrow(new \RuntimeException('boom'));
        $created = ['objects' => ['p/earlier.js']];

        try {
            $this->place(new DiskPlacement($disk, 'p'), 'x.js', 'one', $created);
            $this->fail('expected a refusal');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('boom', $e->getMessage());
        }
        $this->assertSame(['p/earlier.js'], $created['objects']);
    }

    #[Test]
    public function a_disk_write_that_returns_false_is_a_refusal(): void
    {
        $disk = \Mockery::mock(FilesystemAdapter::class);
        $disk->shouldReceive('exists')->andReturn(false);
        $disk->shouldReceive('put')->andReturn(false);
        $created = [];

        $this->expectException(InstallRefused::class);
        $this->place(new DiskPlacement($disk, 'p'), 'x.js', 'one', $created);
    }

    #[Test]
    public function the_factory_gives_a_disk_placement_for_a_driver_that_is_not_local(): void
    {
        $this->useMemoryDisk('mem');

        $this->assertInstanceOf(DiskPlacement::class, (new PlacementFactory)->for('mem', 'grout', '/unused'));
    }

    #[Test]
    public function forget_deletes_one_named_object_and_nothing_else(): void
    {
        $disk = $this->disk();
        $created = [];
        $placement = new DiskPlacement($disk, 'grout');
        $this->place($placement, 'widgets/abc/x.js', 'one', $created);
        $this->place($placement, 'widgets/def/y.js', 'two', $created);

        $placement->forget('widgets/abc/x.js');

        $this->assertSame(['grout/widgets/def/y.js'], $disk->allFiles());
    }

    #[Test]
    public function every_file_is_written_with_the_type_its_extension_names(): void
    {
        // A disk left to guess sniffs the bytes, and libmagic reads `import{...}` as Java: S3
        // then served Lit as text/x-java and the browser refused to run it as a module.
        $adapter = new class extends InMemoryFilesystemAdapter
        {
            /** @var array<string, mixed> */
            public array $types = [];

            public function write(string $path, string $contents, \League\Flysystem\Config $config): void
            {
                $this->types[$path] = $config->get('mimetype');
                parent::write($path, $contents, $config);
            }
        };
        $disk = new FilesystemAdapter(new Filesystem($adapter), $adapter);
        $placement = new DiskPlacement($disk, 'p');
        $created = [];

        $javaLooking = "import{html as e}from\"lit\";class A extends e{}";
        foreach (['a.js', 'b.mjs', 'c.json', 'd.css', 'e.js.map', 'f.md', 'g.svg', 'h.unknown'] as $name) {
            $this->place($placement, $name, $javaLooking, $created);
        }

        $this->assertSame([
            'p/a.js' => 'text/javascript',
            'p/b.mjs' => 'text/javascript',
            'p/c.json' => 'application/json',
            'p/d.css' => 'text/css',
            'p/e.js.map' => 'application/json',
            'p/f.md' => 'text/markdown',
            'p/g.svg' => 'image/svg+xml',
            'p/h.unknown' => null,
        ], $adapter->types);
    }
}
