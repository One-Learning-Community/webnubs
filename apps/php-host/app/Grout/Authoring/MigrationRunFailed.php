<?php

namespace App\Grout\Authoring;

use RuntimeException;

/**
 * The author page's open path could not be run on the server: the records URL is not one this
 * host runs, node timed out, exited non-zero (a records module the permission model refused, a
 * module that would not import, a bundle the author page's resolveBundle refuses, such as a
 * migrations entry exporting no `migrations` array), or printed something that is not `{config, warnings}`. Nothing
 * was migrated.
 */
final class MigrationRunFailed extends RuntimeException {}
