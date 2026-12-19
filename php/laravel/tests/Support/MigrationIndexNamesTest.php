<?php

namespace Tests\Support;

use Illuminate\Support\Facades\DB;
use Tests\PackageTestCase;

/**
 * MySQL refuses an identifier longer than 64 characters, and Laravel names an index from its table
 * and columns. These tests run on SQLite, which has no such limit, so a too-long name would pass
 * here and fail on a host's first migrate. This holds every index the package's migrations create
 * to MySQL's limit.
 */
final class MigrationIndexNamesTest extends PackageTestCase
{
    public function test_every_index_name_fits_mysqls_identifier_limit(): void
    {
        $names = array_map(
            fn (object $row): string => $row->name,
            DB::select("select name from sqlite_master where type = 'index' and name not like 'sqlite_%'"),
        );

        $this->assertNotEmpty($names);

        foreach ($names as $name) {
            $this->assertLessThanOrEqual(64, strlen($name), "Index \"{$name}\" is longer than MySQL's 64-character limit.");
        }
    }
}
