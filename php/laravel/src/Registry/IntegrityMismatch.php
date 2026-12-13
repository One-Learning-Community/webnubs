<?php

namespace WebNubs\Laravel\Registry;

use WebNubs\Laravel\Integrity\Integrity;

/** INTEGRITY-002: the bytes are not the bytes the manifest pins. */
final class IntegrityMismatch extends InstallRefused
{
    /**
     * @param  string|null  $requirement  for a distribution file, the requirement that obliges the host to
     *                                    hash-cover it (FileRole::hashRequirement()); named with INTEGRITY-002
     */
    public function __construct(
        public readonly string $path,
        public readonly string $source,
        public readonly Integrity $expected,
        public readonly Integrity $actual,
        public readonly ?string $requirement = null,
    ) {
        parent::__construct(
            "Content hash mismatch for \"{$path}\" ({$source}): the manifest pins {$expected}, "
            ."the file hashes to {$actual}. Either the file was modified, or it is not the "
            .($requirement === null ? 'module' : 'file').' the manifest describes.'
            .($requirement === null ? '' : " Refused under {$requirement} and INTEGRITY-002; the whole distribution is refused.")
        );
    }
}
