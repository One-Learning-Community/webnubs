<?php

namespace Tests\Registry;

use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Distribution\Descriptor;
use WebNubs\Laravel\Registry\Distribution\DescriptorRefused;
use WebNubs\Laravel\Registry\Distribution\ListedManifest;
use WebNubs\Laravel\Registry\FileRole;

/** What the installer reads from an accepted descriptor or listed manifest, beyond the verdict. */
final class DescriptorTest extends TestCase
{
    private const SHA256 = 'sha256-n4bQgYhMfWWaL+qgxVrQFaO/TxsrC4Is0V1sFbDwCgg=';

    private const SHA512 = 'sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';

    private function full(): array
    {
        return [
            'descriptorVersion' => 1,
            'name' => '@example/widget-mcq',
            'title' => 'Multiple choice',
            'module' => 'dist/mcq.js',
            'elementManifest' => 'custom-elements.json',
            'formSchema' => 'form-schema.json',
            'catalogs' => ['fr' => 'i18n/fr.json', 'en-GB' => 'i18n/en-GB.json'],
            'migrations' => 'dist/migrations.js',
            'externals' => ['lit', 'lit/decorators.js'],
        ];
    }

    public function test_from_json_reads_a_good_document_into_its_fields(): void
    {
        $d = Descriptor::fromJson(json_encode($this->full()));

        $this->assertSame(1, $d->version);
        $this->assertSame('@example/widget-mcq', $d->name);
        $this->assertSame('Multiple choice', $d->title);
        $this->assertSame('dist/mcq.js', $d->module);
        $this->assertSame('custom-elements.json', $d->elementManifest);
        $this->assertSame('form-schema.json', $d->formSchema);
        $this->assertSame(['fr' => 'i18n/fr.json', 'en-GB' => 'i18n/en-GB.json'], $d->catalogs);
        $this->assertSame('dist/migrations.js', $d->migrations);
        $this->assertSame(['lit', 'lit/decorators.js'], $d->externals);
    }

    public function test_optional_members_are_null_or_empty_when_absent(): void
    {
        $d = Descriptor::fromObject(json_decode('{"descriptorVersion":1,"name":"w","title":"W","module":"a.js","externals":[]}'));

        $this->assertNull($d->elementManifest);
        $this->assertNull($d->formSchema);
        $this->assertNull($d->migrations);
        $this->assertSame([], $d->catalogs);
        $this->assertSame([], $d->files());
    }

    public function test_files_come_in_role_order_with_locales_on_catalogs(): void
    {
        $files = Descriptor::fromJson(json_encode($this->full()))->files();

        $this->assertSame([
            [FileRole::ElementManifest, 'custom-elements.json', ''],
            [FileRole::FormSchema, 'form-schema.json', ''],
            [FileRole::Catalog, 'i18n/fr.json', 'fr'],
            [FileRole::Catalog, 'i18n/en-GB.json', 'en-GB'],
            [FileRole::Migrations, 'dist/migrations.js', ''],
        ], array_map(fn ($f) => [$f['role'], $f['path'], $f['locale']], $files));
    }

    public function test_malformed_json_is_refused_as_one_fault_for_a_descriptor(): void
    {
        try {
            Descriptor::fromJson('{nope');
            $this->fail('expected a refusal');
        } catch (DescriptorRefused $e) {
            $this->assertCount(1, $e->faults);
            $this->assertSame('malformed-json', $e->faults[0]->code);
            $this->assertSame('', $e->faults[0]->pointer);
            $this->assertStringStartsWith('grout.json of this distribution: MODULE-034 at : ', $e->getMessage());
        }
    }

    public function test_malformed_json_is_refused_as_one_fault_for_a_manifest(): void
    {
        try {
            ListedManifest::fromJson('');
            $this->fail('expected a refusal');
        } catch (DescriptorRefused $e) {
            $this->assertSame(['malformed-json'], array_map(fn ($f) => $f->code, $e->faults));
            $this->assertStringStartsWith('manifest of this distribution: INTEGRITY-013 at : ', $e->getMessage());
        }
    }

    public function test_a_huge_integer_valued_version_is_an_unsupported_version_not_a_warning(): void
    {
        foreach (['1e22', '-1e22', '2.0', '9007199254740993'] as $number) {
            try {
                Descriptor::fromJson('{"descriptorVersion":'.$number.',"name":"w","title":"W","module":"a.js","externals":[]}');
                $this->fail("expected {$number} to be refused");
            } catch (DescriptorRefused $e) {
                $this->assertSame('unsupported-version', $e->faults[0]->code, $number);
            }
        }
        $this->assertSame('w', Descriptor::fromJson('{"descriptorVersion":1.0,"name":"w","title":"W","module":"a.js","externals":[]}')->name);
    }

    public function test_the_refusal_message_has_one_line_per_fault(): void
    {
        try {
            Descriptor::fromJson('{"descriptorVersion":1,"name":"w","title":"W","module":"../x.js","externals":"lit"}');
            $this->fail('expected a refusal');
        } catch (DescriptorRefused $e) {
            $lines = explode("\n", $e->getMessage());
            $this->assertCount(2, $lines);
            $this->assertCount(2, $e->faults);
            $this->assertStringStartsWith('grout.json of this distribution: MODULE-035 at /module: ', $lines[0]);
            $this->assertStringStartsWith('grout.json of this distribution: MODULE-034 at /externals: ', $lines[1]);
            $this->assertSame($lines[0], $e->faults[0]->line('grout.json', 'this distribution'));
        }
    }

    private function entry(array $over = []): array
    {
        return array_replace([
            'descriptorVersion' => 1,
            'name' => 'w',
            'title' => 'W',
            'module' => ['path' => 'dist/w.js', 'integrity' => self::SHA256],
            'externals' => [],
        ], $over);
    }

    private function manifest(array ...$entries): string
    {
        return json_encode(['modules' => $entries]);
    }

    public function test_a_listed_entry_carries_its_descriptor_and_integrity_by_path(): void
    {
        $hex = 'sha256-'.str_repeat('ab', 32);
        $m = ListedManifest::fromJson($this->manifest(
            $this->entry([
                'formSchema' => ['path' => 'form-schema.json', 'integrity' => $hex],
                'catalogs' => ['fr' => ['path' => 'fr.json', 'integrity' => self::SHA512]],
            ]),
            $this->entry(['name' => 'v']),
        ));

        $this->assertCount(2, $m->entries);
        $e = $m->entries[0];
        $this->assertSame('dist/w.js', $e->descriptor->module);
        $this->assertSame('form-schema.json', $e->descriptor->formSchema);
        $this->assertSame(['fr' => 'fr.json'], $e->descriptor->catalogs);
        $this->assertSame('v', $m->entries[1]->descriptor->name);
        $this->assertSame(['dist/w.js', 'form-schema.json', 'fr.json'], array_keys($e->integrity));
        $this->assertEquals(Integrity::parse(self::SHA256), $e->integrity['dist/w.js']);
        $this->assertEquals(Integrity::parse($hex), $e->integrity['form-schema.json']);
        $this->assertEquals(Integrity::parse(self::SHA512), $e->integrity['fr.json']);
    }

    public function test_a_path_listed_twice_with_different_integrity_is_refused_at_the_second(): void
    {
        $other = 'sha256-'.str_repeat('cd', 32);
        try {
            ListedManifest::fromJson($this->manifest($this->entry([
                'module' => ['path' => 'a.js', 'integrity' => self::SHA256],
                'migrations' => ['path' => 'a.js', 'integrity' => $other],
            ])));
            $this->fail('expected a refusal');
        } catch (DescriptorRefused $e) {
            $this->assertCount(1, $e->faults);
            $this->assertSame('/modules/0/migrations/integrity', $e->faults[0]->pointer);
            $this->assertSame('bad-integrity', $e->faults[0]->code);
            $this->assertStringContainsString('a.js', $e->faults[0]->message);
        }
    }

    public function test_two_locales_on_one_file_with_different_integrity_are_refused(): void
    {
        $other = 'sha256-'.str_repeat('cd', 32);
        try {
            ListedManifest::fromJson($this->manifest($this->entry([
                'catalogs' => [
                    'en' => ['path' => 'c.json', 'integrity' => self::SHA256],
                    'fr' => ['path' => 'c.json', 'integrity' => $other],
                ],
            ])));
            $this->fail('expected a refusal');
        } catch (DescriptorRefused $e) {
            $this->assertSame(['/modules/0/catalogs/fr/integrity'], array_map(fn ($f) => $f->pointer, $e->faults));
        }
    }

    public function test_the_same_path_with_the_same_integrity_is_fine(): void
    {
        $hex = 'sha256-'.bin2hex(base64_decode(substr(self::SHA256, 7)));
        $m = ListedManifest::fromJson($this->manifest($this->entry([
            'catalogs' => [
                'en' => ['path' => 'c.json', 'integrity' => self::SHA256],
                'fr' => ['path' => 'c.json', 'integrity' => $hex],
            ],
        ])));

        $this->assertSame(['en' => 'c.json', 'fr' => 'c.json'], $m->entries[0]->descriptor->catalogs);
    }
}
