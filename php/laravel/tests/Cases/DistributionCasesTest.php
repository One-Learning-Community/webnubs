<?php

namespace Tests\Cases;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Registry\Distribution\Descriptor;
use WebNubs\Laravel\Registry\Distribution\DescriptorRefused;
use WebNubs\Laravel\Registry\Distribution\ListedManifest;

/** Every case under spec/cases/distribution/, by the rule in spec/cases/README.md. */
final class DistributionCasesTest extends TestCase
{
    public const KIND = 'distribution';

    public const EXCEPT = [];

    /** @return array<string, array{object, object}> */
    public static function cases(): array
    {
        return CaseFiles::rows(self::KIND, self::EXCEPT);
    }

    #[DataProvider('cases')]
    public function test_the_case(object $group, object $test): void
    {
        $faults = [];
        try {
            property_exists($test, 'descriptor')
                ? Descriptor::fromObject($test->descriptor)
                : ListedManifest::fromObject($test->manifest);
        } catch (DescriptorRefused $refused) {
            $faults = $refused->faults;
        }

        $actual = [];
        foreach ($faults as $fault) {
            $actual[$fault->pointer][] = $fault->code;
        }

        $this->assertSame($test->valid, $faults === [], json_encode($faults, JSON_UNESCAPED_SLASHES));
        if (! $test->valid) {
            $this->assertNull(Agreement::check($actual, Agreement::expected($test->faults)));
        }
    }
}
