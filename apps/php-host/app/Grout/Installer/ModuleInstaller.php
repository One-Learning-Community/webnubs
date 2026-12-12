<?php

namespace App\Grout\Installer;

use App\Grout\Integrity\HashAlgorithm;
use App\Grout\Integrity\Integrity;
use App\Grout\Support\Filesystems;
use App\Models\InstalledModule;
use Closure;
use Illuminate\Support\Facades\DB;
use JsonException;
use stdClass;
use Throwable;

/**
 * Install-time, server-side verification of widget modules.
 *
 *   INTEGRITY-001  verify each module's content hash against the manifest BEFORE install
 *   INTEGRITY-002  reject an install whose computed hash differs, and report the mismatch
 *   INTEGRITY-003  reject a hash algorithm this host does not implement (see HashAlgorithm)
 *
 * A module may arrive as a widget DISTRIBUTION: the module plus its element manifest, form
 * schema, locale catalogs and an optional migrations entry (FileRole). Every one of those files
 * is hash-covered exactly like the module (FORM-002, FORM-029, AUTHORING-004, MIGRATE-010, each
 * with INTEGRITY-002), and a mismatch on any one of them refuses the whole install.
 *
 * The flow is verify all, then check all, then place, then record:
 *
 *  1. Every module and every file is verified before any byte is written, so a bad file 2 never
 *     leaves file 1 half-installed. A distribution file is read ONCE into a string; that string
 *     is what is hashed, checked, staged, re-hashed and placed.
 *     Before any file is read, every path in the manifest (a file's `path`, a module's `source`)
 *     goes through one resolver: a segment allowlist, the role's extension, no symlink, and a
 *     realpath that stays under `--from`. A catalog's locale must be a plain language tag, and it
 *     is the only value from a manifest that ever reaches a stored name. A JSON file over
 *     MAX_JSON_BYTES is refused before it is hashed.
 *  1b. The verified bytes are checked: an element manifest yields AUTHORING-004's tag set
 *     (ElementManifest), a catalog must be a flat key-to-string object (FORM-028), and every
 *     form schema across the whole install goes through the install gate (FormSchemaGate) in one
 *     batch, its `configVersion` taken from the gate's verdict. A migrations entry has no content
 *     check: it is code, it is hash-covered, and it is authoring-only.
 *  2. Each module is placed at an immutable, content-addressed path,
 *     `widgets/<first 16 hex of sha256>/<file>` (see servedPath()). A placed name is never
 *     overwritten (ENVELOPE-015): identical bytes already there are a no-op, and different
 *     bytes there are a refusal. Bytes are copied to a temp name in the staging directory,
 *     which is OUTSIDE the web root, re-hashed, and only then hard-linked into place. A temp
 *     copy is never fetchable by URL, and a hard link never replaces an existing name. A link
 *     cannot cross filesystems, so staging on another device is refused. Distribution files are
 *     placed the same way under the PRIVATE authoring root, at `<first 16 hex of sha256>/<canonical
 *     name>` (FileRole::storedName), so no URL for them exists (MIGRATE-011) and old versions stay.
 *  3. The install record is written in one transaction. The logical path stays the row's
 *     identity; the served path is derived from it and the bytes. A module's file rows are
 *     replaced by exactly the files this install verified.
 *
 * If placing or recording fails, the files THIS run created are removed. A file that existed
 * before the run is never deleted, because a cached page may still reference it.
 *
 * Not the same check the viewer does. The viewer verifies bytes at LOAD time
 * in the browser; that has no install to reject, so it does not discharge
 * these three. Only this tier is the audit artifact.
 */
final class ModuleInstaller
{
    private const SAFE_FILENAME = '/^[A-Za-z0-9][A-Za-z0-9._-]*\.js$/';

    /** One segment of a path inside `--from`: no `.`, `..`, empty or dot-leading segment matches. */
    private const SAFE_SEGMENT = '/^[A-Za-z0-9][A-Za-z0-9._-]*$/D';

    /** A catalog locale: the only manifest value that reaches a stored name (`<locale>.json`). */
    private const LOCALE = '/^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$/D';

    /** The most bytes a JSON-role file may have. Checked before the file is read in full. */
    public const MAX_JSON_BYTES = 1048576;

    private const NEVER_OVERWRITTEN = 'an immutable URL is never overwritten (ENVELOPE-015)';

    /**
     * @param  string|null  $authoringRoot  where distribution files are stored; a manifest listing files needs it
     * @param  FormSchemaGate|null  $formSchemaGate  the form schema install gate; a manifest listing files needs it.
     *                                               Both are optional so a module-only install needs neither node nor an authoring root.
     */
    public function __construct(
        private readonly string $publicRoot,
        private readonly string $widgetsDir,
        private readonly string $stagingRoot,
        private readonly ?string $authoringRoot = null,
        private readonly ?FormSchemaGate $formSchemaGate = null,
    ) {}

    public function widgetsDir(): string
    {
        return $this->widgetsDir;
    }

    /**
     * Where the bytes of a logical module path are served: the one place this rule lives.
     * `widgets/x.js` with sha256 `85c8d985…` is served at `widgets/85c8d9852f53d6ac/x.js`.
     */
    public static function servedPath(string $logicalPath, string $sha256Hex): string
    {
        return dirname($logicalPath).'/'.substr($sha256Hex, 0, 16).'/'.basename($logicalPath);
    }

    /**
     * @return list<VerifiedModule>
     *
     * @throws InstallRefused nothing new is left on disk and nothing was recorded
     */
    public function install(Manifest $manifest, string $sourceDir): array
    {
        if ($manifest->entries === []) {
            throw new InstallRefused('Nothing to install.');
        }

        $listsFiles = array_filter($manifest->entries, fn (ManifestEntry $e) => $e->files !== []) !== [];
        if ($listsFiles && ($this->authoringRoot === null || $this->formSchemaGate === null)) {
            throw new InstallRefused(
                'The install lists distribution files (element manifest, form schema, catalogs or migrations), but this '
                .'installer has no authoring root and form schema gate to install them with.'
            );
        }

        $verified = array_map(
            fn (ManifestEntry $entry) => $this->verify($entry, rtrim($sourceDir, '/')),
            $manifest->entries,
        );

        $verified = $this->check($verified);

        $this->commit($verified);

        return $verified;
    }

    /**
     * Content checks on the VERIFIED bytes. They run after every hash check has passed and
     * before anything is placed.
     *
     * @param  list<VerifiedModule>  $modules
     * @return list<VerifiedModule>
     *
     * @throws InstallRefused
     */
    private function check(array $modules): array
    {
        $items = [];
        $owners = [];
        $tags = [];
        $tokens = [];
        foreach ($modules as $m => $module) {
            foreach ($module->files as $file) {
                match ($file->role) {
                    FileRole::ElementManifest => [$tags[$m], $tokens[$m]] = [
                        ElementManifest::customFieldTags($file->bytes, $file->sourcePath, $module->path),
                        ElementManifest::tokens($file->bytes),
                    ],
                    FileRole::Catalog => self::checkCatalog($file, $module->path),
                    FileRole::FormSchema => null,
                    FileRole::Migrations => null,
                };

                if ($file->role === FileRole::FormSchema) {
                    $items[] = ['file' => $file->sourcePath, 'module' => $module->path, 'text' => $file->bytes];
                    $owners[] = $m;
                }
            }
        }

        $configVersions = [];
        if ($items !== []) {
            // Guarded by install(): a manifest listing files needs a gate.
            foreach ($this->formSchemaGate->check($items) as $i => $verdict) {
                $configVersions[$owners[$i]] = $verdict['configVersion'];
            }
        }

        return array_map(
            fn (int $m) => $modules[$m]->withChecks($configVersions[$m] ?? null, $tags[$m] ?? null, $tokens[$m] ?? null),
            array_keys($modules),
        );
    }

    /**
     * FORM-028: one flat key-to-string JSON catalog. Decoded in OBJECT mode, so `{"0":"z"}` stays
     * an object and is never taken for a list.
     *
     * @throws InstallRefused naming the file, FORM-028 and the pointer of the first offending key
     */
    private static function checkCatalog(VerifiedFile $file, string $module): void
    {
        try {
            $catalog = json_decode($file->bytes, false, 64, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw InstallRefused::atPointer($file->sourcePath, $module, 'FORM-028', '', "not valid JSON: {$e->getMessage()}");
        }

        if (! $catalog instanceof stdClass) {
            throw InstallRefused::atPointer($file->sourcePath, $module, 'FORM-028', '', 'a catalog must be a flat JSON object mapping each key to a string');
        }

        foreach (get_object_vars($catalog) as $key => $value) {
            if (! is_string($value)) {
                throw InstallRefused::atPointer(
                    $file->sourcePath, $module, 'FORM-028', InstallRefused::pointer((string) $key),
                    'every catalog value must be a string (a flat key-to-string map)',
                );
            }
        }
    }

    /**
     * Give a file already installed at its LOGICAL path (the pre-content-addressed layout) its
     * served path, for the backfill migration. The file is adopted only when its bytes match
     * the digest the install record already vouches for. Returns null, and places nothing,
     * otherwise.
     */
    public function adoptInstalledFile(string $logicalPath, Integrity $recorded): ?string
    {
        $filename = basename($logicalPath);
        if (! $this->isLogicalPath($logicalPath, $filename)) {
            return null;
        }

        $file = "{$this->publicRoot}/{$logicalPath}";
        if (is_link($file) || ! is_file($file)) {
            return null;
        }

        // Check and hash one private copy, staged outside the web root, so the bytes placed are
        // the bytes checked.
        try {
            $copy = $this->stageCopy($file, $filename);
        } catch (InstallRefused) {
            return null;
        }

        $created = ['files' => [], 'dirs' => []];
        try {
            if (! $recorded->matchesFile($copy)) {
                return null;
            }

            $sha256 = (string) hash_file('sha256', $copy);
            $servedPath = self::servedPath($logicalPath, $sha256);
            $this->place($this->publicRoot, $servedPath, $sha256, fn () => $this->stageCopy($copy, $filename), $created);

            return $servedPath;
        } catch (InstallRefused) {
            $this->removeCreated($created);

            return null;
        } finally {
            @unlink($copy);
        }
    }

    private function isLogicalPath(string $path, string $filename): bool
    {
        return $path === "{$this->widgetsDir}/{$filename}"
            && preg_match(self::SAFE_FILENAME, $filename) === 1;
    }

    private function verify(ManifestEntry $entry, string $sourceDir): VerifiedModule
    {
        if (! $this->isLogicalPath($entry->path, $entry->filename())) {
            throw new InstallRefused(
                "Module \"{$entry->path}\" must be a plain .js file directly under \"{$this->widgetsDir}/\"."
            );
        }

        $this->assertDistributionShape($entry);

        $source = $this->resolveInside($sourceDir, $entry->sourceFile(), '.js', "Module \"{$entry->path}\": source");

        $sha256 = hash_file('sha256', $source);
        if ($sha256 === false) {
            throw new InstallRefused("Could not read \"{$source}\" to hash it.");
        }
        $servedPath = self::servedPath($entry->path, $sha256);

        if ($entry->integrity !== null && ! $entry->integrity->matchesFile($source)) {
            throw new IntegrityMismatch(
                $entry->path, $source, $entry->integrity, Integrity::ofFile($source, $entry->integrity->algorithm),
            );
        }

        $files = array_map(fn (DistributionFile $file) => $this->verifyFile($entry, $file, $sourceDir), $entry->files);

        return new VerifiedModule(
            $entry->path, $entry->integrity ?? Integrity::ofFile($source), $entry->title, $source,
            recordedOnly: $entry->integrity === null, servedPath: $servedPath, sha256: $sha256,
            files: $files, sourcePath: $entry->source,
        );
    }

    /**
     * Read a distribution file ONCE and hash that string. Nothing else in the install reads the
     * file again: the checks, the staged copy and the placed file all come from these bytes.
     *
     * @throws InstallRefused
     */
    private function verifyFile(ManifestEntry $entry, DistributionFile $file, string $sourceDir): VerifiedFile
    {
        $label = $file->label($entry->path);
        $source = $this->resolveInside($sourceDir, $file->path, $file->role->extension(), "Module \"{$entry->path}\": {$file->role->value}");

        // The cap is checked before the file is read in full, and the read is bounded too, so a
        // file growing between the two checks is still refused rather than read.
        $cap = $file->role->isJson() ? self::MAX_JSON_BYTES : null;
        $tooBig = fn (int $size) => new InstallRefused(
            "{$label} is {$size} bytes, over the ".self::MAX_JSON_BYTES.'-byte cap for a JSON authoring file. '
            .'It was refused before it was hashed.'
        );
        if ($cap !== null && ($size = (int) @filesize($source)) > $cap) {
            throw $tooBig($size);
        }

        $bytes = $cap === null ? @file_get_contents($source) : @file_get_contents($source, false, null, 0, $cap + 1);
        if ($bytes === false) {
            throw new InstallRefused("Could not read {$label} to hash it.");
        }
        if ($cap !== null && strlen($bytes) > $cap) {
            throw $tooBig(strlen($bytes));
        }

        $sha256 = hash('sha256', $bytes);

        if ($file->integrity !== null) {
            $actual = hash($file->integrity->algorithm->value, $bytes);
            if (! hash_equals($file->integrity->digest, $actual)) {
                throw new IntegrityMismatch(
                    $label, $source, $file->integrity, new Integrity($file->integrity->algorithm, $actual),
                    $file->role->hashRequirement(),
                );
            }
        }

        return new VerifiedFile(
            role: $file->role,
            locale: $file->locale,
            integrity: $file->integrity ?? new Integrity(HashAlgorithm::Sha256, $sha256),
            sha256: $sha256,
            sourcePath: $file->path,
            storedPath: substr($sha256, 0, 16).'/'.$file->role->storedName($file->locale),
            bytes: $bytes,
            recordedOnly: $file->integrity === null,
        );
    }

    /**
     * The per-module rules that need no file read: every catalog locale is a plain language tag,
     * and a module has at most one element manifest, one form schema and one migrations entry,
     * and at most one catalog per locale.
     *
     * @throws InstallRefused
     */
    private function assertDistributionShape(ManifestEntry $entry): void
    {
        $seen = [];
        foreach ($entry->files as $file) {
            if ($file->role === FileRole::Catalog && preg_match(self::LOCALE, $file->locale) !== 1) {
                throw new InstallRefused(
                    "Module \"{$entry->path}\": catalog {$file->path} has locale ".self::show($file->locale).', which is not a '
                    .'language tag this host stores: a lowercase language of 2 or 3 letters, then optional "-" subtags '
                    .'of up to 8 letters or digits (e.g. en, pt-BR).'
                );
            }

            $key = "{$file->role->value} {$file->locale}";
            if (isset($seen[$key])) {
                throw new InstallRefused("Module \"{$entry->path}\" lists more than one ".(
                    $file->role === FileRole::Catalog ? "catalog for locale \"{$file->locale}\"" : $file->role->value
                )." ({$seen[$key]} and {$file->path}).");
            }
            $seen[$key] = $file->path;
        }
    }

    /**
     * The ONE resolver for a path the manifest or the flags give inside `--from`: a file's `path`
     * and a module's `source`. Returns the real path of a regular file under `--from`.
     *
     * @throws InstallRefused naming the offending value
     */
    private function resolveInside(string $sourceDir, string $relative, string $extension, string $label): string
    {
        $show = self::show($relative);
        $refuse = fn (string $why) => new InstallRefused("{$label} path {$show} is refused: {$why}");

        if ($relative === '') {
            throw $refuse('it is empty.');
        }
        if (str_contains($relative, "\0")) {
            throw $refuse('it contains a NUL byte.');
        }
        if (str_contains($relative, '\\')) {
            throw $refuse('it contains a backslash; separate segments with "/".');
        }
        if (str_starts_with($relative, '/')) {
            throw $refuse('it is absolute; every path is relative to --from.');
        }
        foreach (explode('/', $relative) as $segment) {
            if (preg_match(self::SAFE_SEGMENT, $segment) !== 1) {
                throw $refuse('segment '.self::show($segment).' is not allowed. A segment starts with a letter or digit and '
                    .'holds only letters, digits, ".", "_" and "-", so ".", ".." and empty segments never resolve.');
            }
        }
        if (! str_ends_with($relative, $extension)) {
            throw $refuse("this file must be a {$extension} file.");
        }

        $root = realpath($sourceDir);
        if ($root === false || ! is_dir($root)) {
            throw new InstallRefused("No directory at \"{$sourceDir}\".");
        }

        $joined = "{$sourceDir}/{$relative}";
        if (is_link($joined)) {
            throw $refuse('it is a symlink. Install the file itself.');
        }

        $real = realpath($joined);
        if ($real === false || ! is_file($real)) {
            throw new InstallRefused("{$label} {$show}: there is no file at \"{$joined}\".");
        }
        if (! str_starts_with($real, $root.'/')) {
            throw $refuse("it resolves to \"{$real}\", outside --from (\"{$root}\").");
        }

        return $real;
    }

    private static function show(string $value): string
    {
        return (string) json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    }

    /**
     * Place every module at its served path, then record them together. On any failure,
     * remove only what this run created.
     *
     * @param  list<VerifiedModule>  $modules
     */
    private function commit(array $modules): void
    {
        /** @var array{files: list<string>, dirs: list<string>} $created */
        $created = ['files' => [], 'dirs' => []];

        try {
            foreach ($modules as $module) {
                $this->place(
                    $this->publicRoot, $module->servedPath, $module->sha256,
                    fn () => $this->stageCopy($module->source, basename($module->servedPath)), $created,
                );

                foreach ($module->files as $file) {
                    $this->place(
                        (string) $this->authoringRoot, $file->storedPath, $file->sha256,
                        fn () => $this->stageBytes($file->bytes, basename($file->storedPath)), $created,
                    );
                }
            }

            DB::transaction(function () use ($modules) {
                foreach ($modules as $module) {
                    $row = InstalledModule::updateOrCreate(
                        ['path' => $module->path],
                        [
                            'source' => $module->sourcePath,
                            'integrity' => $module->integrity,
                            'title' => $module->title,
                            'served_path' => $module->servedPath,
                            'config_version' => $module->configVersion,
                            'custom_field_tags' => $module->customFieldTags,
                            'tokens' => $module->tokens,
                        ],
                    );

                    // Exactly what this install verified. Old stored files stay on disk, as a
                    // module's old digests do.
                    $row->files()->delete();
                    foreach ($module->files as $file) {
                        $row->files()->create([
                            'role' => $file->role,
                            'locale' => $file->locale,
                            'integrity' => $file->integrity,
                            'stored_path' => $file->storedPath,
                            'source_path' => $file->sourcePath,
                        ]);
                    }
                }
            });
        } catch (Throwable $e) {
            $this->removeCreated($created);

            throw $e;
        }
    }

    /** @param array{files?: list<string>, dirs?: list<string>} $created */
    private function removeCreated(array $created): void
    {
        foreach ($created['files'] ?? [] as $file) {
            @unlink($file);
        }
        // Deepest first; rmdir only removes a directory that is left empty.
        foreach (array_reverse($created['dirs'] ?? []) as $dir) {
            @rmdir($dir);
        }
    }

    /**
     * Copy $source to a fresh temp name in the staging directory, outside the web root.
     *
     * @throws InstallRefused
     */
    private function stageCopy(string $source, string $filename): string
    {
        $temp = $this->stagingName($filename);
        if (! @copy($source, $temp)) {
            @unlink($temp);
            throw new InstallRefused("Could not copy \"{$source}\" into the install staging directory.");
        }

        return $temp;
    }

    /**
     * Write verified bytes to a fresh temp name in the staging directory, outside the web root.
     *
     * @throws InstallRefused
     */
    private function stageBytes(string $bytes, string $filename): string
    {
        $temp = $this->stagingName($filename);
        if (@file_put_contents($temp, $bytes) !== strlen($bytes)) {
            @unlink($temp);
            throw new InstallRefused("Could not write \"{$filename}\" into the install staging directory.");
        }

        return $temp;
    }

    /** @throws InstallRefused */
    private function stagingName(string $filename): string
    {
        if (! is_dir($this->stagingRoot) && ! @mkdir($this->stagingRoot, 0o755, true) && ! is_dir($this->stagingRoot)) {
            throw new InstallRefused('Could not create the install staging directory.');
        }

        return "{$this->stagingRoot}/{$filename}.".bin2hex(random_bytes(6)).'.incoming';
    }

    /**
     * Put the bytes $stage writes into staging at $root/$servedPath, without ever replacing an
     * existing name. $root is the public root for a module and the authoring root for a
     * distribution file; the rules are the same for both.
     *
     * @param  Closure(): string  $stage  writes the bytes to a temp name in staging and returns it
     * @param  array{files?: list<string>, dirs?: list<string>}  $created  what this call created is appended
     *
     * @throws InstallRefused
     */
    private function place(string $root, string $servedPath, string $sha256, Closure $stage, array &$created): void
    {
        $target = "{$root}/{$servedPath}";
        $dir = dirname($target);

        if (file_exists($target) || is_link($target)) {
            $this->assertAlreadyHolds($target, $sha256, $servedPath);

            return;
        }

        // Nothing appears under the root until the verified bytes are linked into place.
        $temp = $stage();

        try {
            // The bytes placed must be the bytes verified: close the gap between verify and copy.
            if (! hash_equals($sha256, (string) hash_file('sha256', $temp))) {
                throw new InstallRefused("The bytes copied for \"{$servedPath}\" are not the bytes verified; nothing was placed.");
            }

            $missing = [];
            for ($d = $dir; ! is_dir($d) && $d !== dirname($d); $d = dirname($d)) {
                $missing[] = $d;
            }
            if ($missing !== [] && ! @mkdir($dir, 0o755, true) && ! is_dir($dir)) {
                throw new InstallRefused("Could not create the directory for \"{$servedPath}\".");
            }
            foreach (array_reverse($missing) as $d) {
                $created['dirs'][] = $d;
            }

            if (! Filesystems::same($this->stagingRoot, $dir)) {
                throw new InstallRefused(
                    'The install staging directory and the directory it installs into are on different filesystems, and a '
                    ."hard link cannot cross them. Put storage/ and public/ on one filesystem. \"{$servedPath}\" was not placed."
                );
            }

            if (! @link($temp, $target)) {
                $reason = error_get_last()['message'] ?? 'unknown reason';
                clearstatcache(true, $target);
                if (file_exists($target) || is_link($target)) {
                    $this->assertAlreadyHolds($target, $sha256, $servedPath, $reason);

                    return;
                }
                throw new InstallRefused("Could not place \"{$servedPath}\": {$reason}");
            }

            $created['files'][] = $target;
        } finally {
            @unlink($temp);
        }
    }

    /** @throws InstallRefused unless $target is a regular file holding exactly $sha256's bytes */
    private function assertAlreadyHolds(string $target, string $sha256, string $servedPath, ?string $linkFailure = null): void
    {
        $why = $linkFailure === null ? '' : " (placing it failed: {$linkFailure})";

        if (is_link($target) || ! is_file($target)) {
            throw new InstallRefused("\"{$servedPath}\" exists and is not a regular file; ".self::NEVER_OVERWRITTEN.$why.'.');
        }

        if (! hash_equals($sha256, (string) hash_file('sha256', $target))) {
            throw new InstallRefused("\"{$servedPath}\" already holds different bytes; ".self::NEVER_OVERWRITTEN.$why.'.');
        }
    }
}
