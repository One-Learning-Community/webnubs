<?php

namespace WebNubs\Laravel\Registry;

use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Integrity\MalformedIntegrity;
use WebNubs\Laravel\Integrity\UnsupportedHashAlgorithm;
use WebNubs\Laravel\Registry\Archive\ArchiveReader;
use WebNubs\Laravel\Registry\Distribution\Descriptor;
use WebNubs\Laravel\Registry\Distribution\DescriptorRefused;
use WebNubs\Laravel\Registry\Distribution\Distribution;
use WebNubs\Laravel\Registry\Distribution\ListedManifest;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The service a host's admin pages call to install a widget: from a tarball and the integrity
 * value that pins it, from a folder and a listed manifest, or from a folder it trusts on first
 * install. Each one reads the distribution, then hands it to the Installer, which verifies,
 * checks, places and records it.
 *
 * Every refusal is an InstallRefused whose message is readable as it stands. A refused
 * descriptor or manifest keeps its faults as the previous exception (DescriptorRefused).
 */
final class WidgetInstaller
{
    /** @param array<string, mixed> $config `config('webnubs.registry')` */
    public function __construct(
        private readonly Installer $installer,
        private readonly array $config,
    ) {}

    /**
     * Install a widget from a gzip-compressed tar archive on this server's disk, read in memory
     * and never extracted.
     *
     * The path is a plain file path. One with a scheme (`ftp://`, `phar://`, `data://`, ...) is
     * refused before anything is opened, so a stream wrapper is never reached from here.
     *
     * @param  string  $path  a path to the archive file
     * @param  string  $integrity  the archive's integrity, `<algorithm>-<digest>` in base64 or hex
     * @return list<InstalledModule>
     *
     * @throws InstallRefused
     */
    public function installArchiveFile(string $path, string $integrity): array
    {
        $maxArchive = (int) $this->config['max_archive_bytes'];

        if (str_contains($path, '://') || str_contains($path, "\0")) {
            throw new InstallRefused('"'.addcslashes(substr($path, 0, 200), "\0..\37").'" is not a plain file path: an archive file is named by a path with no scheme.');
        }
        if (! is_file($path)) {
            throw new InstallRefused("Could not read \"{$path}\".");
        }

        $label = basename($path);
        $size = (int) @filesize($path);
        if ($size > $maxArchive) {
            throw new InstallRefused(InstallRefused::line(
                $label, 'this distribution', 'INTEGRITY-012', '',
                "The archive is {$size} bytes, over the {$maxArchive}-byte limit. It was refused before it was read.",
            ));
        }
        $bytes = @file_get_contents($path, false, null, 0, $maxArchive + 1);
        if ($bytes === false) {
            throw new InstallRefused("Could not read \"{$path}\".");
        }

        return $this->installBytes($bytes, $label, $integrity);
    }

    /**
     * Install a widget from the bytes of a gzip-compressed tar archive, already in memory.
     * The bytes are never taken for a path.
     *
     * @param  string  $bytes  the archive's bytes
     * @param  string  $integrity  the archive's integrity, `<algorithm>-<digest>` in base64 or hex
     * @return list<InstalledModule>
     *
     * @throws InstallRefused
     */
    public function installArchiveBytes(string $bytes, string $integrity): array
    {
        return $this->installBytes($bytes, 'the archive', $integrity);
    }

    /** @return list<InstalledModule> */
    private function installBytes(string $bytes, string $label, string $integrity): array
    {
        $maxArchive = (int) $this->config['max_archive_bytes'];

        try {
            $pin = Integrity::parse($integrity);
        } catch (MalformedIntegrity $e) {
            throw new InstallRefused(InstallRefused::line('the integrity value', 'this install', 'INTEGRITY-014', '', $e->getMessage()), 0, $e);
        } catch (UnsupportedHashAlgorithm $e) {
            throw new InstallRefused(InstallRefused::line('the integrity value', 'this install', 'INTEGRITY-003', '', $e->getMessage()), 0, $e);
        }

        $module = ArchiveReader::read($bytes, $pin, $maxArchive, (int) $this->config['max_entry_bytes'], $label);

        return $this->installer->install(new Distribution([$module]));
    }

    /**
     * Install the modules a listed manifest names, from a folder, each file checked against the
     * integrity the manifest lists for it (INTEGRITY-013).
     *
     * @return list<InstalledModule>
     *
     * @throws InstallRefused
     */
    public function installFolder(string $dir, string $manifestFile): array
    {
        $json = @file_get_contents($manifestFile);
        if ($json === false) {
            throw new InstallRefused("Could not read the manifest at \"{$manifestFile}\".");
        }

        try {
            $manifest = ListedManifest::fromJson($json);
        } catch (DescriptorRefused $e) {
            throw new InstallRefused($e->getMessage(), 0, $e);
        }

        return $this->installer->install(FolderReader::read($dir, $manifest));
    }

    /**
     * Trust on first install: the folder's own `grout.json` names its files, and every digest is
     * recorded, not checked.
     *
     * @return list<InstalledModule>
     *
     * @throws InstallRefused
     */
    public function trustFolder(string $dir): array
    {
        $file = rtrim($dir, '/').'/grout.json';
        if (is_link($file) || ! is_file($file)) {
            throw new InstallRefused(InstallRefused::line(
                'grout.json', 'this distribution', 'MODULE-033', '', "There is no grout.json (a regular file) at \"{$file}\".",
            ));
        }
        $json = @file_get_contents($file, false, null, 0, FolderReader::MAX_JSON_BYTES + 1);
        if ($json === false || strlen($json) > FolderReader::MAX_JSON_BYTES) {
            throw new InstallRefused("grout.json could not be read, or is over the ".FolderReader::MAX_JSON_BYTES.'-byte limit.');
        }

        try {
            $descriptor = Descriptor::fromJson($json);
        } catch (DescriptorRefused $e) {
            throw new InstallRefused($e->getMessage(), 0, $e);
        }

        return $this->trustDescriptor($dir, $descriptor);
    }

    /**
     * Trust on first install with a descriptor the caller built, for a folder that has no `grout.json`.
     *
     * @return list<InstalledModule>
     *
     * @throws InstallRefused
     */
    public function trustDescriptor(string $dir, Descriptor $descriptor): array
    {
        return $this->installer->install(FolderReader::trust($dir, $descriptor));
    }

    public function widgetsDir(): string
    {
        return $this->installer->widgetsDir();
    }
}
