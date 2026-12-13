<?php

namespace Tests\Registry;

use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use Tests\Support\TarBuilder;
use WebNubs\Laravel\Integrity\HashAlgorithm;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Archive\ArchiveReader;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\InstallRefused;

/** What the archive reader reads and what it refuses to read, built from hand-made ustar archives. */
final class ArchiveReaderTest extends TestCase
{
    private const MAX_ARCHIVE = 1048576;

    private const MAX_ENTRY = 262144;

    /** @return array<string, string> path => bytes of a small distribution */
    private static function files(array $descriptor = []): array
    {
        return [
            'grout.json' => json_encode([
                'descriptorVersion' => 1, 'name' => '@acme/w', 'title' => 'W', 'module' => 'dist/w.js',
                'elementManifest' => 'custom-elements.json', 'externals' => ['lit'], ...$descriptor,
            ]),
            'dist/w.js' => 'export const w = 1;',
            'custom-elements.json' => '{"schemaVersion":"1.0.0","modules":[]}',
            'package.json' => '{"name":"@acme/w","version":"1.2.3"}',
        ];
    }

    private static function tar(string $root = 'package/', ?array $files = null): TarBuilder
    {
        $tar = TarBuilder::new();
        if ($root !== '') {
            $tar->dir($root);
        }
        foreach ($files ?? self::files() as $path => $bytes) {
            $tar->file($root.$path, $bytes);
        }

        return $tar;
    }

    private function read(string $gz, ?Integrity $integrity = null, int $maxArchive = self::MAX_ARCHIVE, int $maxEntry = self::MAX_ENTRY)
    {
        return ArchiveReader::read($gz, $integrity ?? Integrity::ofBytes($gz, HashAlgorithm::Sha512), $maxArchive, $maxEntry, 'w.tgz');
    }

    private function assertRefused(string $rule, callable $read, string $contains = ''): void
    {
        try {
            $read();
            $this->fail('Expected a refusal.');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString($rule, $e->getMessage());
            $this->assertStringContainsString('w.tgz of this distribution: ', $e->getMessage());
            $this->assertStringContainsString($contains, $e->getMessage());
        }
    }

    #[Test]
    public function a_package_rooted_archive_installs(): void
    {
        $gz = self::tar()->withMetadata(0o755, 1000, 1000, 499162500)->gz();
        $module = $this->read($gz);

        $this->assertSame('@acme/w', $module->descriptor->name);
        $this->assertSame('export const w = 1;', $module->moduleBytes);
        $this->assertSame('1.2.3', $module->version);
        $this->assertSame((string) Integrity::ofBytes($gz, HashAlgorithm::Sha512), $module->archiveIntegrity);
        $this->assertSame('w.tgz', $module->sourceLabel);
        $this->assertCount(1, $module->files);
        $this->assertSame(FileRole::ElementManifest, $module->files[0]->role);
        $this->assertSame('{"schemaVersion":"1.0.0","modules":[]}', $module->files[0]->bytes);
    }

    #[Test]
    public function a_real_tarball_with_files_in_any_order_installs(): void
    {
        $files = array_reverse(self::files(), true);
        $module = $this->read(self::tar('package/', $files)->withMetadata(0o644, 501, 20, 499162500)->gz());

        $this->assertSame('@acme/w', $module->descriptor->name);
    }

    #[Test]
    public function an_archive_rooted_at_the_distribution_installs(): void
    {
        $module = $this->read(self::tar('')->gz());

        $this->assertSame('export const w = 1;', $module->moduleBytes);
        $this->assertNull($this->read(self::tar('', ['grout.json' => self::files()['grout.json'], 'dist/w.js' => 'x', 'custom-elements.json' => '{}'])->gz())->version);
    }

    #[Test]
    public function a_package_json_that_does_not_parse_gives_no_version(): void
    {
        $files = self::files();
        $files['package.json'] = '{nope';

        $this->assertNull($this->read(self::tar('package/', $files)->gz())->version);
    }

    #[Test]
    public function two_top_level_directories_are_refused(): void
    {
        $gz = self::tar('package/')->file('other/x.js', 'x')->gz();

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), 'top-level');
    }

    #[Test]
    public function a_symlink_entry_is_refused(): void
    {
        $gz = self::tar()->symlink('package/dist/link.js', '/etc/passwd')->gz();

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), 'link');
    }

    #[Test]
    public function a_hard_link_entry_is_refused(): void
    {
        $gz = self::tar()->hardlink('package/dist/link.js', 'package/dist/w.js')->gz();

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), 'link');
    }

    #[Test]
    public function a_device_or_fifo_entry_is_refused(): void
    {
        foreach (['3', '4', '6'] as $type) {
            $gz = self::tar()->special('package/dev', $type)->gz();
            $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), 'package/dev');
        }
    }

    #[Test]
    public function a_dotdot_name_is_refused(): void
    {
        $gz = self::tar()->file('package/../evil.js', 'x')->gz();

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), '..');
    }

    #[Test]
    public function an_absolute_name_is_refused(): void
    {
        $gz = self::tar()->file('/etc/evil.js', 'x')->gz();

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), 'absolute');
    }

    #[Test]
    public function a_duplicate_name_is_refused(): void
    {
        $gz = self::tar()->file('package/dist/w.js', 'export const w = 2;')->gz();

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), 'twice');
    }

    #[Test]
    public function a_duplicate_that_only_differs_by_a_dot_segment_is_refused(): void
    {
        $gz = self::tar()->file('package/./dist/w.js', 'export const w = 2;')->gz();

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), 'twice');
    }

    #[Test]
    public function a_gnu_long_name_header_is_refused(): void
    {
        $gz = self::tar()->gnuLongName('package/'.str_repeat('a', 150).'.js')->file('package/short.js', 'x')->gz();

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), 'GNU');
    }

    #[Test]
    public function a_gnu_long_link_header_and_a_pax_global_header_are_refused(): void
    {
        $this->assertRefused('INTEGRITY-012', fn () => $this->read(self::tar()->gnuLongLink('x')->file('package/a.js', 'x')->gz()), 'GNU');
        $this->assertRefused('INTEGRITY-012', fn () => $this->read(TarBuilder::new()->paxGlobal(['comment' => 'x'])->file('package/grout.json', '{}')->gz()), 'global');
    }

    #[Test]
    public function a_pax_path_header_is_honoured(): void
    {
        $long = 'package/dist/'.str_repeat('a', 130).'.js';
        $files = self::files(['module' => 'dist/'.str_repeat('a', 130).'.js']);
        unset($files['dist/w.js']);

        $tar = TarBuilder::new()->dir('package/');
        foreach ($files as $path => $bytes) {
            $tar->file('package/'.$path, $bytes);
        }
        $tar->pax(['path' => $long])->file('package/dist/placeholder', 'export const long = 1;');

        $module = $this->read($tar->gz());

        $this->assertSame('export const long = 1;', $module->moduleBytes);
    }

    /** @return array<string, array{string, string}> */
    public static function skippedPaxKeys(): array
    {
        $cases = [];
        foreach (['atime' => '1.5', 'ctime' => '2', 'mtime' => '3.25', 'uid' => '501', 'gid' => '20', 'uname' => 'dan', 'gname' => 'staff', 'comment' => 'hi',
            'SCHILY.xattr.user.x' => 'v', 'LIBARCHIVE.creationtime' => '4'] as $key => $value) {
            $cases[$key] = [$key, $value];
        }

        return $cases;
    }

    #[Test]
    #[\PHPUnit\Framework\Attributes\DataProvider('skippedPaxKeys')]
    public function pax_timestamps_ownership_and_vendor_metadata_are_skipped(string $key, string $value): void
    {
        $module = $this->read(self::tar()->pax([$key => $value, 'mtime' => '9'])->file('package/README.md', 'x')->gz());

        $this->assertSame('@acme/w', $module->descriptor->name);
    }

    #[Test]
    #[\PHPUnit\Framework\Attributes\DataProvider('refusedPaxKeys')]
    public function other_pax_keys_are_refused(string $key, string $value): void
    {
        $gz = self::tar()->pax([$key => $value])->file('package/a.js', 'x')->gz();

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), $key);
    }

    /** @return array<string, array{string, string}> */
    public static function refusedPaxKeys(): array
    {
        return [
            'linkpath' => ['linkpath', 'x'],
            'GNU.sparse.size' => ['GNU.sparse.size', '10'],
            'hdrcharset' => ['hdrcharset', 'BINARY'],
            'an unknown key' => ['x.custom', 'v'],
        ];
    }

    #[Test]
    public function a_pax_record_whose_length_underflows_or_overruns_is_refused(): void
    {
        foreach (["3 a=\n", "5 path=x\n", "99 path=x\n", "6 ab\n", "4 =\n"] as $record) {
            $header = TarBuilder::new()->raw(self::paxBlock($record))->file('package/a.js', 'x')->gz();
            $this->assertRefused('INTEGRITY-012', fn () => $this->read($header), 'PAX');
        }
    }

    private static function paxBlock(string $data): string
    {
        $tar = TarBuilder::new()->entry('PaxHeader/e', 'x', $data)->tar(false);

        return $tar;
    }

    #[Test]
    public function a_stray_root_file_beside_one_top_level_directory_names_the_mixed_layout(): void
    {
        $gz = self::tar()->file('stray.txt', 'x')->gz();

        try {
            $this->read($gz);
            $this->fail('Expected a refusal.');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('INTEGRITY-012', $e->getMessage());
            $this->assertStringContainsString('mixes layouts', $e->getMessage());
            $this->assertStringContainsString('stray.txt', $e->getMessage());
            $this->assertStringNotContainsString('no grout.json', $e->getMessage());
        }
    }

    #[Test]
    public function a_pax_path_that_climbs_out_is_refused(): void
    {
        $gz = self::tar()->pax(['path' => 'package/../../evil.js'])->file('package/a.js', 'x')->gz();

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), '..');
    }

    #[Test]
    public function a_bad_header_checksum_is_refused(): void
    {
        $gz = self::tar()->withBadChecksum('package/a.js', 'x')->gz();

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), 'checksum');
    }

    #[Test]
    public function an_archive_without_the_two_closing_blocks_is_refused(): void
    {
        $gz = self::tar()->gz(false);

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), 'end');
    }

    #[Test]
    public function an_entry_that_runs_past_the_end_of_the_archive_is_refused(): void
    {
        $tar = self::tar()->tar(false);
        $header = TarBuilder::new()->file('package/big.js', str_repeat('x', 1024))->tar(false);
        $gz = gzencode($tar.substr($header, 0, 512 + 100), 9);

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz));
    }

    #[Test]
    public function an_archive_whose_hash_differs_is_refused_before_it_is_decompressed(): void
    {
        $notGzip = 'this is not a gzip stream';
        $wrong = Integrity::ofBytes('something else', HashAlgorithm::Sha512);

        try {
            $this->read($notGzip, $wrong);
            $this->fail('Expected a refusal.');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('INTEGRITY-002', $e->getMessage());
            $this->assertStringContainsString('hash', $e->getMessage());
            $this->assertStringNotContainsString('gzip', $e->getMessage());
        }
    }

    #[Test]
    public function bytes_that_are_not_gzip_are_refused_once_the_hash_matches(): void
    {
        $notGzip = 'this is not a gzip stream';

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($notGzip), 'gzip');
    }

    #[Test]
    public function a_truncated_gzip_stream_is_refused(): void
    {
        $gz = substr(self::tar()->gz(), 0, -20);

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz), 'gzip');
    }

    #[Test]
    public function a_decompression_bomb_is_refused(): void
    {
        $bomb = gzencode(str_repeat("\0", 2 * 1024 * 1024), 9);
        $this->assertLessThan(65536, strlen($bomb));

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($bomb, null, 65536), 'decompress');
    }

    #[Test]
    public function an_archive_over_the_size_cap_is_refused(): void
    {
        $gz = self::tar()->gz();

        $this->assertRefused('INTEGRITY-012', fn () => $this->read($gz, null, 100), 'bytes');
    }

    #[Test]
    public function a_file_over_the_entry_cap_is_refused(): void
    {
        $files = self::files();
        $files['dist/w.js'] = str_repeat('x', 5000);

        $this->assertRefused('INTEGRITY-012', fn () => $this->read(self::tar('package/', $files)->gz(), null, self::MAX_ARCHIVE, 4096), 'dist/w.js');
    }

    #[Test]
    public function a_file_the_descriptor_names_but_the_archive_lacks_is_refused(): void
    {
        $files = self::files();
        unset($files['custom-elements.json']);

        $this->assertRefused('MODULE-035', fn () => $this->read(self::tar('package/', $files)->gz()), 'custom-elements.json');
    }

    #[Test]
    public function files_the_descriptor_does_not_name_are_ignored(): void
    {
        $gz = self::tar()->file('package/README.md', str_repeat('x', 400000))->file('package/dist/extra.js', 'y')->gz();
        $module = $this->read($gz);

        $this->assertSame('@acme/w', $module->descriptor->name);
        $this->assertCount(1, $module->files);
    }

    #[Test]
    public function a_missing_grout_json_is_refused_citing_MODULE_033(): void
    {
        $files = self::files();
        unset($files['grout.json']);

        $this->assertRefused('MODULE-033', fn () => $this->read(self::tar('package/', $files)->gz()), 'grout.json');
    }

    #[Test]
    public function a_grout_json_the_descriptor_refuses_is_refused_with_its_faults(): void
    {
        $files = self::files();
        $files['grout.json'] = json_encode(['descriptorVersion' => 1, 'name' => '@acme/w']);

        try {
            $this->read(self::tar('package/', $files)->gz());
            $this->fail('Expected a refusal.');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('MODULE-034', $e->getMessage());
            $this->assertStringContainsString('/title', $e->getMessage());
        }
    }

    #[Test]
    public function the_sha256_form_and_the_base64_form_of_the_pin_both_verify(): void
    {
        $gz = self::tar()->gz();

        foreach (HashAlgorithm::cases() as $algorithm) {
            $integrity = Integrity::parse(Integrity::ofBytes($gz, $algorithm)->toSri());
            $this->assertSame('@acme/w', $this->read($gz, $integrity)->descriptor->name);
        }
    }

    #[Test]
    public function files_returns_every_file_relative_to_the_single_top_folder(): void
    {
        $gz = self::tar()->gz();
        $files = ArchiveReader::files($gz, Integrity::ofBytes($gz), self::MAX_ARCHIVE, self::MAX_ENTRY);

        $this->assertSame('export const w = 1;', $files['dist/w.js']);
        $names = array_keys($files);
        sort($names);
        $this->assertSame(['custom-elements.json', 'dist/w.js', 'grout.json', 'package.json'], $names);
    }

    #[Test]
    public function files_holds_each_file_to_the_entry_limit_and_the_pin(): void
    {
        $gz = self::tar()->gz();

        try {
            ArchiveReader::files($gz, Integrity::ofBytes($gz), self::MAX_ARCHIVE, 10);
            $this->fail('Expected a refusal.');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('over the 10-byte limit', $e->getMessage());
        }

        $this->expectException(\WebNubs\Laravel\Registry\IntegrityMismatch::class);
        ArchiveReader::files($gz, Integrity::ofBytes('other'), self::MAX_ARCHIVE, self::MAX_ENTRY);
    }
}
