<?php

namespace Tests\Cases;

use PHPUnit\Framework\TestCase;

/**
 * No case file goes unread: every folder under spec/cases/ has a runner here, and each runner's
 * data provider has one row per test on disk. A new folder or file fails this until it runs.
 */
final class EveryCaseRunsTest extends TestCase
{
    private const RUNNERS = [
        'distribution' => DistributionCasesTest::class,
        'envelope' => EnvelopeCasesTest::class,
        'form-schema' => FormSchemaCasesTest::class,
        'settings' => SettingsCasesTest::class,
    ];

    public function test_every_case_folder_has_a_runner(): void
    {
        $this->assertSame(array_keys(self::RUNNERS), CaseFiles::kinds());
    }

    public function test_every_runner_reads_every_test_of_every_file(): void
    {
        foreach (self::RUNNERS as $kind => $runner) {
            $this->assertSame($kind, $runner::KIND);
            $this->assertSame([], $runner::EXCEPT, "{$runner} leaves files out");

            $onDisk = 0;
            foreach (CaseFiles::read($kind) as $groups) {
                foreach ($groups as $group) {
                    $onDisk += count($group->tests);
                }
            }
            $this->assertGreaterThan(0, $onDisk);
            $this->assertCount($onDisk, $runner::cases(), $kind);
        }
    }
}
