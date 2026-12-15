<?php

namespace WebNubs\Laravel\Registry\Remote;

use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Lists installed widgets that have a newer version in the registry they came from. It asks each
 * registry for its metadata only: it downloads nothing and installs nothing, because an update is a
 * new approval of an exact version.
 *
 * A newer version means the registry's `latest` tag is a stable version (no pre-release part) above
 * the installed one. The tag is the publisher's own statement of the current release, so a
 * pre-release or a backport is never offered. A registry that cannot be asked is reported for its
 * widgets and does not stop the others.
 */
final class Outdated
{
    private const STABLE = '/^\d+\.\d+\.\d+(?:\+[0-9A-Za-z.-]+)?$/D';

    public function __construct(private readonly PackageRegistry $registry) {}

    public function check(): OutdatedReport
    {
        $available = [];
        $failed = [];

        $rows = InstalledModule::current()->whereNotNull('origin_registry')->whereNotNull('origin_package')->orderBy('name')->get();
        foreach ($rows as $row) {
            try {
                $latest = $this->registry->latestVersion((string) $row->origin_registry, (string) $row->origin_package);
            } catch (InstallRefused $e) {
                $failed[$row->name] = $e->getMessage();

                continue;
            }

            if ($latest !== null && preg_match(self::STABLE, $latest) === 1 && version_compare($latest, $row->version ?? '0.0.0') > 0) {
                $available[] = new OutdatedWidget($row->name, (string) $row->origin_package, (string) $row->origin_registry, (string) ($row->version ?? ''), $latest);
            }
        }

        return new OutdatedReport($available, $failed);
    }
}
