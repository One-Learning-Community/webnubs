<?php

namespace WebNubs\Laravel\Registry\Archive;

use JsonException;
use stdClass;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Distribution\Descriptor;
use WebNubs\Laravel\Registry\Distribution\DescriptorRefused;
use WebNubs\Laravel\Registry\Distribution\DistributionFile;
use WebNubs\Laravel\Registry\Distribution\DistributionModule;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Registry\IntegrityMismatch;

/**
 * Reads a widget distribution from a gzip-compressed tar archive (INTEGRITY-012), entirely in
 * memory. Nothing is ever written to disk, so a hostile archive can only be refused.
 *
 * The order is fixed:
 *
 *  1. The archive's bytes are hashed against the pinned integrity. Nothing else is looked at
 *     until that matches, so unverified bytes never reach the decompressor.
 *  2. The bytes are inflated in chunks with a running cap of four times the archive limit
 *     (never in one call), so a decompression bomb stops where it passes the cap.
 *  3. The ustar stream is parsed. Regular files are kept (by offset); directories are skipped;
 *     links, devices, FIFOs, GNU long-name headers and PAX global headers are refused. A PAX
 *     extended header's `path` and `size` are honoured; timestamps, ownership, `comment` and
 *     `SCHILY.*` / `LIBARCHIVE.*` keys are skipped; any other key is refused. Every header checksum is
 *     checked, and the archive must end with two zero blocks.
 *  4. Every name must be relative, with no `..` segment, and each may appear once. The
 *     descriptor sits at the root or under exactly one top-level directory.
 *  5. `grout.json` is read through Descriptor, and the files it names are taken.
 *
 * Because the archive verified, every file in it is covered. The module and each file are
 * therefore handed on with their own sha256 as their integrity: the installer reports them as
 * verified, and records the archive's own hash and the package's version beside them.
 */
final class ArchiveReader
{
    private const BLOCK = 512;

    /** Compressed bytes fed to the inflater at a time; this bounds how far past the cap it can run. */
    private const CHUNK = 4096;

    private const WHO = 'this distribution';

    /**
     * @param  string  $label  what a refusal calls the archive: its file name, or "the archive"
     *
     * @throws InstallRefused
     */
    public static function read(string $bytes, Integrity $integrity, int $maxArchive, int $maxEntry, string $label = 'the archive'): DistributionModule
    {
        [$refuse, $tar, $entries, $prefix] = self::open($bytes, $integrity, $maxArchive, $label);

        $grout = $entries[$prefix.'grout.json'] ?? null;
        if ($grout === null && $prefix === '') {
            $dirs = [];
            foreach (array_keys($entries) as $name) {
                if (str_contains($name, '/')) {
                    $dirs[strstr($name, '/', true)] = true;
                }
            }
            if (count($dirs) === 1 && isset($entries[array_key_first($dirs).'/grout.json'])) {
                $strays = array_values(array_filter(array_keys($entries), fn (string $n) => ! str_contains($n, '/')));
                throw $refuse('INTEGRITY-012', '', 'The archive mixes layouts: grout.json sits under '.array_key_first($dirs).'/, but '
                    .implode(', ', $strays).' sits at the root beside it. Put every file at the root, or every file under one top-level directory.');
            }
        }
        if ($grout === null) {
            throw $refuse('MODULE-033', '', 'The archive has no grout.json at its root'.($prefix === '' ? '' : " (looked in {$prefix})").'.');
        }
        self::assertSize($grout, $maxEntry, '', $refuse);

        try {
            $descriptor = Descriptor::fromJson(substr($tar, $grout->offset, $grout->size));
        } catch (DescriptorRefused $e) {
            throw new InstallRefused($e->getMessage(), 0, $e);
        }

        $take = function (string $path, string $pointer) use ($entries, $prefix, $tar, $maxEntry, $refuse): string {
            $entry = $entries[$prefix.$path] ?? null;
            if ($entry === null) {
                throw $refuse('MODULE-035', $pointer, "The descriptor names {$path}, and the archive has no such file.");
            }
            self::assertSize($entry, $maxEntry, $pointer, $refuse);

            return substr($tar, $entry->offset, $entry->size);
        };

        $moduleBytes = $take($descriptor->module, '/module');
        $files = [];
        foreach ($descriptor->files() as $file) {
            $pointer = match ($file['role']) {
                FileRole::ElementManifest => '/elementManifest',
                FileRole::FormSchema => '/formSchema',
                FileRole::Catalog => '/catalogs/'.Descriptor::escape($file['locale']),
                FileRole::Migrations => '/migrations',
                FileRole::AuthoringModule => '/authoring/module',
            };
            $fileBytes = $take($file['path'], $pointer);
            $files[] = new DistributionFile($file['role'], $file['locale'], $file['path'], $fileBytes, Integrity::ofBytes($fileBytes));
        }

        return new DistributionModule(
            $descriptor, $moduleBytes, Integrity::ofBytes($moduleBytes), $files, $label,
            archiveIntegrity: (string) $integrity,
            version: self::version($entries[$prefix.'package.json'] ?? null, $tar, $maxEntry),
        );
    }

    /**
     * Every file of an archive that is rooted at one top folder (or at nothing), by its path
     * relative to that folder. The same checks as read(): the pin first, then the bounded
     * inflate, the strict tar parse and the name rules. Each file is held to $maxEntry.
     *
     * @return array<string, string> path => bytes
     *
     * @throws InstallRefused
     */
    public static function files(string $bytes, Integrity $integrity, int $maxArchive, int $maxEntry, string $label = 'the archive'): array
    {
        [$refuse, $tar, $entries, $prefix] = self::open($bytes, $integrity, $maxArchive, $label);

        $files = [];
        foreach ($entries as $name => $entry) {
            self::assertSize($entry, $maxEntry, InstallRefused::pointer($name), $refuse);
            $files[substr($name, strlen($prefix))] = substr($tar, $entry->offset, $entry->size);
        }

        return $files;
    }

    /**
     * The shared front of read() and files().
     *
     * @return array{callable(string, string, string): InstallRefused, string, array<string, TarEntry>, string} refuse, tar, entries, prefix
     *
     * @throws InstallRefused
     */
    private static function open(string $bytes, Integrity $integrity, int $maxArchive, string $label): array
    {
        $refuse = fn (string $rule, string $pointer, string $message) => new InstallRefused(
            InstallRefused::line($label, self::WHO, $rule, $pointer, $message)
        );

        if (strlen($bytes) > $maxArchive) {
            throw $refuse('INTEGRITY-012', '', 'The archive is '.strlen($bytes)." bytes, over the {$maxArchive}-byte limit. It was refused before it was read.");
        }

        $actual = Integrity::ofBytes($bytes, $integrity->algorithm);
        if (! $integrity->matchesBytes($bytes)) {
            throw new IntegrityMismatch($label, $label, $integrity, $actual, 'INTEGRITY-001');
        }

        $tar = self::inflate($bytes, $maxArchive * 4, $refuse);
        $entries = self::entries($tar, $refuse);

        return [$refuse, $tar, $entries, self::rootOf($entries, $refuse)];
    }

    /** @param callable(string, string, string): InstallRefused $refuse */
    private static function inflate(string $bytes, int $cap, callable $refuse): string
    {
        $context = inflate_init(ZLIB_ENCODING_GZIP);
        if ($context === false) {
            throw $refuse('INTEGRITY-012', '', 'This host cannot decompress gzip.');
        }

        $out = '';
        $length = strlen($bytes);
        for ($i = 0; $i < $length; $i += self::CHUNK) {
            $piece = @inflate_add($context, substr($bytes, $i, self::CHUNK), ZLIB_NO_FLUSH);
            if ($piece === false) {
                throw $refuse('INTEGRITY-012', '', 'The archive is not a valid gzip stream.');
            }
            $out .= $piece;
            if (strlen($out) > $cap) {
                throw $refuse('INTEGRITY-012', '', "The archive decompresses to more than {$cap} bytes (four times its limit). It was refused as a decompression bomb.");
            }
            if (inflate_get_status($context) === ZLIB_STREAM_END) {
                return $out;
            }
        }

        throw $refuse('INTEGRITY-012', '', 'The gzip stream ends early; the archive is truncated.');
    }

    /**
     * @param  callable(string, string, string): InstallRefused  $refuse
     * @return array<string, TarEntry> by normalised name
     */
    private static function entries(string $tar, callable $refuse): array
    {
        $zero = str_repeat("\0", self::BLOCK);
        $length = strlen($tar);
        $files = [];
        $pax = null;

        for ($pos = 0;;) {
            $header = substr($tar, $pos, self::BLOCK);
            if (strlen($header) < self::BLOCK) {
                throw $refuse('INTEGRITY-012', '', 'The tar stream ends without its two closing zero blocks.');
            }
            if ($header === $zero) {
                if (substr($tar, $pos + self::BLOCK, self::BLOCK) !== $zero) {
                    throw $refuse('INTEGRITY-012', '', 'The tar stream ends without its two closing zero blocks.');
                }
                if ($pax !== null) {
                    throw $refuse('INTEGRITY-012', '', 'A PAX header is not followed by an entry.');
                }

                return $files;
            }

            if (! self::checksumHolds($header)) {
                throw $refuse('INTEGRITY-012', '', "The tar header at byte {$pos} has a bad checksum.");
            }
            if (! in_array(substr($header, 257, 5), ['ustar'], true)) {
                throw $refuse('INTEGRITY-012', '', "The tar header at byte {$pos} is not ustar.");
            }

            $type = $header[156];
            $name = self::cstring(substr($header, 345, 155)) === ''
                ? self::cstring(substr($header, 0, 100))
                : self::cstring(substr($header, 345, 155)).'/'.self::cstring(substr($header, 0, 100));
            $size = self::octal(substr($header, 124, 12));
            if ($size === null) {
                throw $refuse('INTEGRITY-012', InstallRefused::pointer($name), 'This entry has a size that is not a plain octal number.');
            }
            $data = $pos + self::BLOCK;

            if ($type === 'x') {
                if ($pax !== null) {
                    throw $refuse('INTEGRITY-012', '', 'Two PAX headers in a row.');
                }
                $pax = self::pax(self::slice($tar, $data, $size, $name, $refuse), $refuse);
                $pos = $data + self::padded($size);

                continue;
            }

            if (isset($pax['path'])) {
                $name = $pax['path'];
            }
            if (isset($pax['size'])) {
                $size = $pax['size'];
            }
            $pax = null;
            $pointer = InstallRefused::pointer($name);

            $refused = match ($type) {
                '1', '2' => 'a link',
                '3', '4' => 'a device',
                '6' => 'a FIFO',
                'L', 'K' => 'a GNU long-name header',
                'g' => 'a PAX global header',
                '0', "\0", '5' => null,
                default => "an entry of type {$type}",
            };
            if ($refused !== null) {
                throw $refuse('INTEGRITY-012', $pointer, "The archive holds {$refused} ({$name}), and a distribution may hold only files and directories.");
            }

            $clean = self::normalise($name, $pointer, $refuse);
            $isDir = $type === '5' || (str_ends_with($name, '/') && $size === 0);

            self::slice($tar, $data, $size, $name, $refuse);
            $pos = $data + self::padded($size);

            if ($isDir) {
                continue;
            }
            if ($clean === '') {
                throw $refuse('INTEGRITY-012', $pointer, 'This entry has no name.');
            }
            if (isset($files[$clean])) {
                throw $refuse('INTEGRITY-012', InstallRefused::pointer($clean), 'The archive holds this name twice.');
            }
            $files[$clean] = new TarEntry($clean, $data, $size);
        }
    }

    /** @param callable(string, string, string): InstallRefused $refuse */
    private static function slice(string $tar, int $offset, int $size, string $name, callable $refuse): string
    {
        if ($offset + $size > strlen($tar)) {
            throw $refuse('INTEGRITY-012', InstallRefused::pointer($name), 'This entry runs past the end of the archive.');
        }

        return substr($tar, $offset, $size);
    }

    private static function padded(int $size): int
    {
        return (int) (ceil($size / self::BLOCK) * self::BLOCK);
    }

    private static function checksumHolds(string $header): bool
    {
        $stored = self::octal(substr($header, 148, 8));
        if ($stored === null) {
            return false;
        }
        $sum = array_sum(unpack('C*', substr($header, 0, 148).'        '.substr($header, 156)));

        return $sum === $stored;
    }

    /** A tar number field: octal digits, ended by NUL or space. null when it is anything else (base-256 included). */
    private static function octal(string $field): ?int
    {
        $text = trim(self::cstring($field), " \0");
        if ($text === '') {
            return 0;
        }

        return preg_match('/^[0-7]+$/D', $text) === 1 ? (int) octdec($text) : null;
    }

    private static function cstring(string $field): string
    {
        $nul = strpos($field, "\0");

        return $nul === false ? $field : substr($field, 0, $nul);
    }

    /**
     * A PAX extended header: `path` and `size` only.
     *
     * @param  callable(string, string, string): InstallRefused  $refuse
     * @return array{path?: string, size?: int}
     */
    private static function pax(string $data, callable $refuse): array
    {
        $out = [];
        for ($pos = 0; $pos < strlen($data);) {
            $space = strpos($data, ' ', $pos);
            $len = $space === false ? '' : substr($data, $pos, $space - $pos);
            if ($space === false || preg_match('/^[1-9][0-9]{0,9}$/D', $len) !== 1) {
                throw $refuse('INTEGRITY-012', '', 'A PAX header holds a record that is not well formed.');
            }
            // The record is `<len> <key>=<value>\n`: at least the prefix, a space, "k=" and the newline.
            if ((int) $len < strlen($len) + 1 + 2 + 1 || $pos + (int) $len > strlen($data)) {
                throw $refuse('INTEGRITY-012', '', 'A PAX header holds a record whose length is shorter than the record or runs past the header.');
            }
            $record = substr($data, $space + 1, (int) $len - ($space + 1 - $pos));
            if (! str_ends_with($record, "\n") || ! str_contains($record, '=')) {
                throw $refuse('INTEGRITY-012', '', 'A PAX header holds a record that is not well formed.');
            }
            [$key, $value] = explode('=', substr($record, 0, -1), 2);
            $pos += (int) $len;

            if ($key === 'path') {
                if (str_contains($value, "\0")) {
                    throw $refuse('INTEGRITY-012', '', 'A PAX path holds a NUL byte.');
                }
                $out['path'] = $value;
            } elseif ($key === 'size') {
                if (preg_match('/^[0-9]{1,15}$/D', $value) !== 1) {
                    throw $refuse('INTEGRITY-012', '', 'A PAX size is not a plain number.');
                }
                $out['size'] = (int) $value;
            } elseif (! self::isPaxMetadata($key)) {
                throw $refuse('INTEGRITY-012', '', "A PAX header carries \"{$key}\"; only path and size are honoured, and only timestamps, ownership and vendor metadata may be skipped.");
            }
        }

        return $out;
    }

    /** PAX keys that describe the file's owner or times and change nothing a host extracts. */
    private static function isPaxMetadata(string $key): bool
    {
        return in_array($key, ['atime', 'ctime', 'mtime', 'uid', 'gid', 'uname', 'gname', 'comment'], true)
            || str_starts_with($key, 'SCHILY.')
            || str_starts_with($key, 'LIBARCHIVE.');
    }

    /**
     * Drop `./` and empty segments; refuse an absolute name, a backslash, a drive letter and `..`.
     *
     * @param  callable(string, string, string): InstallRefused  $refuse
     */
    private static function normalise(string $name, string $pointer, callable $refuse): string
    {
        if (str_contains($name, "\0") || str_contains($name, '\\')) {
            throw $refuse('INTEGRITY-012', $pointer, 'This name holds a NUL byte or a backslash.');
        }
        if (str_starts_with($name, '/') || preg_match('/^[A-Za-z]:/', $name) === 1) {
            throw $refuse('INTEGRITY-012', $pointer, 'This name is absolute.');
        }

        $kept = [];
        foreach (explode('/', $name) as $segment) {
            if ($segment === '..') {
                throw $refuse('INTEGRITY-012', $pointer, 'This name has a ".." segment.');
            }
            if ($segment !== '' && $segment !== '.') {
                $kept[] = $segment;
            }
        }

        return implode('/', $kept);
    }

    /**
     * The folder the descriptor's paths are relative to: '' when the archive is rooted at the
     * distribution, `<dir>/` when one top-level directory holds every entry.
     *
     * @param  array<string, TarEntry>  $entries
     * @param  callable(string, string, string): InstallRefused  $refuse
     */
    private static function rootOf(array $entries, callable $refuse): string
    {
        $tops = [];
        foreach (array_keys($entries) as $name) {
            if (! str_contains($name, '/')) {
                return '';
            }
            $tops[strstr($name, '/', true)] = true;
        }

        if (count($tops) > 1) {
            throw $refuse('INTEGRITY-012', '', 'The archive has more than one top-level directory ('.implode(', ', array_keys($tops)).'). The descriptor must sit at the root or under exactly one.');
        }

        return $tops === [] ? '' : array_key_first($tops).'/';
    }

    /** @param callable(string, string, string): InstallRefused $refuse */
    private static function assertSize(TarEntry $entry, int $maxEntry, string $pointer, callable $refuse): void
    {
        if ($entry->size > $maxEntry) {
            throw $refuse('INTEGRITY-012', $pointer, "{$entry->name} is {$entry->size} bytes, over the {$maxEntry}-byte limit for one file.");
        }
    }

    private static function version(?TarEntry $entry, string $tar, int $maxEntry): ?string
    {
        if ($entry === null || $entry->size > $maxEntry) {
            return null;
        }
        try {
            $package = json_decode(substr($tar, $entry->offset, $entry->size), false, 64, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return null;
        }

        return $package instanceof stdClass && isset($package->version) && is_string($package->version) && $package->version !== ''
            ? $package->version
            : null;
    }
}
