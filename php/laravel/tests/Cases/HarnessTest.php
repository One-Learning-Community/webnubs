<?php

namespace Tests\Cases;

use PHPUnit\Framework\TestCase;

/** The case-agreement rule, ported one for one from content-validate's harness.test.js. */
final class HarnessTest extends TestCase
{
    public function test_it_drops_every_pointer_that_is_an_ancestor_of_another_and_only_those(): void
    {
        $this->assertEqualsCanonicalizing(['/a/b', '/ab'], Agreement::deepest(['', '/a', '/a/b', '/ab']));
    }

    public function test_an_escaped_slash_is_part_of_one_token(): void
    {
        $this->assertEqualsCanonicalizing(['/a~1b', '/a'], Agreement::deepest(['/a~1b', '/a']));
    }

    public function test_it_keeps_the_root_when_it_is_the_only_pointer(): void
    {
        $this->assertSame([''], Agreement::deepest(['']));
    }

    public function test_expected_errors_group_by_pointer_and_a_bare_pointer_maps_to_nothing(): void
    {
        $expected = Agreement::expected([
            (object) ['pointer' => '/a', 'check' => 'url'],
            (object) ['pointer' => '/a', 'check' => 'asset-ref'],
            (object) ['pointer' => '/b'],
            (object) ['pointer' => '/c', 'code' => 'dangling-slot'],
        ]);
        $this->assertEqualsCanonicalizing(['url', 'asset-ref'], $expected['/a']);
        $this->assertSame([], $expected['/b']);
        $this->assertSame(['dangling-slot'], $expected['/c']);
    }

    public function test_it_passes_when_the_actual_errors_also_carry_ancestors(): void
    {
        $this->assertNull(Agreement::check(['' => [], '/a' => [], '/a/b' => ['url']], ['/a/b' => ['url']]));
    }

    public function test_it_fails_on_an_extra_deepest_pointer_and_says_which(): void
    {
        $this->assertStringContainsString('/b', (string) Agreement::check(['/a' => [], '/b' => []], ['/a' => []]));
    }

    public function test_it_fails_on_a_missing_pointer_and_says_which(): void
    {
        $this->assertStringContainsString('/c', (string) Agreement::check(['/a' => []], ['/a' => [], '/c' => []]));
    }

    public function test_it_fails_when_a_check_is_missing_at_a_pointer(): void
    {
        $this->assertNotNull(Agreement::check(['/a' => []], ['/a' => ['url']]));
    }

    public function test_it_fails_when_a_pointer_carries_two_checks_and_the_case_expects_one(): void
    {
        $this->assertNotNull(Agreement::check(['/a' => ['url', 'format']], ['/a' => ['url']]));
    }

    public function test_checks_at_a_pointer_dropped_as_an_ancestor_are_ignored(): void
    {
        $this->assertNull(Agreement::check(['/a' => ['url'], '/a/b' => []], ['/a/b' => []]));
    }

    public function test_the_case_files_are_read_in_object_mode(): void
    {
        $files = CaseFiles::read('settings');
        $this->assertArrayHasKey('url.json', $files);
        $this->assertIsObject($files['url.json'][0]);
        $this->assertSame(['distribution', 'envelope', 'form-schema', 'settings'], CaseFiles::kinds());
    }
}
