<?php

namespace WebNubs\Laravel\Registry\Remote;

use WebNubs\Laravel\Delivery\ExternalsCheck;
use WebNubs\Laravel\Delivery\Prebuilt\ActiveSets;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Integrity\MalformedIntegrity;
use WebNubs\Laravel\Integrity\UnsupportedHashAlgorithm;
use WebNubs\Laravel\Registry\Archive\ArchiveReader;
use WebNubs\Laravel\Registry\Distribution\Distribution;
use WebNubs\Laravel\Registry\Distribution\DistributionModule;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Installs a widget from a registry in two steps that share no state, so a host can run them as
 * two requests.
 *
 * `inspect` looks a package up, downloads it, reads it in memory and says what it is. Nothing is
 * installed. `install` takes the exact `name@version` and the hash the admin approved, asks the
 * registry again, refuses if it now reports a different hash, and installs only bytes that match
 * the approved hash, through the same pinned path every archive install uses. The approved hash is
 * the pin.
 *
 * A widget's identity is its descriptor's name, and an install under that name replaces the row. So
 * a registry install must carry a descriptor named for its own package, or one package could take
 * another's widget. Replacing a widget that came from somewhere else is refused unless the host
 * says it means it.
 */
final class RegistryInstaller
{
    /** @param array<string, mixed> $config the `webnubs.registry` array */
    public function __construct(
        private readonly PackageRegistry $registry,
        private readonly Installer $installer,
        private readonly ActiveSets $active,
        private readonly ExternalsCheck $externals,
        private readonly array $config,
    ) {}

    /** @throws \WebNubs\Laravel\Registry\InstallRefused */
    public function inspect(string $spec, ?string $registry = null): Candidate
    {
        $package = $this->registry->resolve(PackageSpec::parse($spec), $registry);
        $module = $this->read($package, $package->integrity);
        $existing = InstalledModule::current()->firstWhere('name', $module->descriptor->name);

        $runtime = $this->active->manifest(SetKind::Runtime);

        return new Candidate(
            $package,
            $module->descriptor->name,
            $module->descriptor->title,
            $module->version,
            array_values($module->descriptor->externals),
            $runtime === null ? [] : $this->externals->missing($module->descriptor->externals, $runtime),
            strlen($module->moduleBytes),
            array_any($module->files, fn ($file) => $file->role === FileRole::FormSchema),
            $package->integrity,
            $existing?->version,
            $existing?->origin(),
            $this->change($existing, $package),
        );
    }

    /**
     * @return list<InstalledModule>
     *
     * @throws \WebNubs\Laravel\Registry\InstallRefused
     */
    public function install(string $exactSpec, string $approvedIntegrity, ?string $registry = null, bool $allowOriginChange = false): array
    {
        $spec = PackageSpec::parse($exactSpec);
        if (! $spec->isExactVersion()) {
            throw new RegistryRefused("An install names one exact version, such as {$spec->name}@1.2.3, not \"{$spec->selector}\". Inspect the package first and approve the version it names.");
        }

        $approved = $this->approved($approvedIntegrity);
        $package = $this->registry->resolve($spec, $registry);
        if ($package->integrity->algorithm !== $approved->algorithm || ! hash_equals($package->integrity->digest, $approved->digest)) {
            throw new RegistryRefused("The registry at {$package->source->host()} now reports a different hash for {$package->spec()} than the one approved. Nothing was installed. Inspect it again.");
        }

        $module = $this->read($package, $approved);
        $existing = InstalledModule::current()->firstWhere('name', $module->descriptor->name);
        if ($existing !== null && ! $allowOriginChange && ! $package->origin()->equals($existing->origin())) {
            throw new RegistryRefused(
                "{$module->descriptor->name} is already installed from ".self::described($existing->origin())
                .'. Installing it from '.self::described($package->origin()).' replaces it, so the host has to say so explicitly.'
            );
        }

        return $this->installer->install(new Distribution([$module->withOrigin($package->origin())]));
    }

    /** Downloads the tarball and reads it pinned to `$pin`, then checks it is the package it was fetched as. */
    private function read(ResolvedPackage $package, Integrity $pin): DistributionModule
    {
        $module = ArchiveReader::read(
            $this->registry->download($package), $pin,
            (int) $this->config['max_archive_bytes'], (int) $this->config['max_entry_bytes'],
            'the tarball for '.$package->spec(),
        );

        if ($module->descriptor->name !== $package->name) {
            throw new RegistryRefused("The package {$package->name} carries a widget named {$module->descriptor->name}. A registry install installs a widget under its own package name.");
        }
        if ($module->version !== $package->version) {
            throw new RegistryRefused("The registry lists {$package->spec()}, but its tarball says version ".($module->version ?? '(none)').'.');
        }

        return $module;
    }

    private function change(?InstalledModule $existing, ResolvedPackage $package): Change
    {
        if ($existing === null) {
            return Change::New;
        }
        if (! $package->origin()->equals($existing->origin())) {
            return Change::OtherOrigin;
        }

        return match (true) {
            $existing->version === null => Change::Update,
            version_compare($package->version, $existing->version) > 0 => Change::Update,
            version_compare($package->version, $existing->version) < 0 => Change::Downgrade,
            default => Change::Reinstall,
        };
    }

    private function approved(string $value): Integrity
    {
        try {
            return Integrity::parse($value);
        } catch (MalformedIntegrity|UnsupportedHashAlgorithm $e) {
            throw new RegistryRefused('The approved hash cannot be read: '.$e->getMessage(), 0, $e);
        }
    }

    private static function described(?Origin $origin): string
    {
        return $origin === null ? 'a tarball or folder' : "{$origin->package} at {$origin->registry}";
    }
}
