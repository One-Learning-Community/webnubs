<?php

namespace Tests\Authoring;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Authoring\WidgetName;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/** A widget names itself in its own catalog (FORM-042, FORM-043); short of that, its installed title stands. */
final class WidgetNameTest extends PackageTestCase
{
    use InstallsWidgets;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpDistributionRoots();
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    /** @param array<string, mixed> $extra */
    private function install(array $extra, ?string $catalog): InstalledModule
    {
        if ($catalog !== null) {
            $this->write('en.json', $catalog);
        }

        return $this->installQuestion(extra: $extra, descriptor: $catalog === null ? [] : ['catalogs' => ['en' => 'en.json']]);
    }

    private function named(InstalledModule $module, string $locale = 'en'): string
    {
        return $this->app->make(WidgetName::class)->of($module, $locale);
    }

    #[Test]
    public function the_name_comes_from_the_widgets_own_catalog_in_that_language_only(): void
    {
        $module = $this->install(['x-grout' => ['name' => 'q.name']], '{"q.name":"Ask"}');

        $this->assertSame('Ask', $this->named($module));
        $this->assertSame('Title of @acme/question', $this->named($module, 'fr'));
    }

    #[Test]
    public function a_schema_that_names_nothing_or_has_no_catalog_keeps_the_installed_title(): void
    {
        $this->assertSame('Title of @acme/question', $this->named($this->install([], '{"q.name":"Ask"}')));
        $this->assertSame('Title of @acme/question', $this->named($this->install(['x-grout' => ['name' => 'q.name']], null)));
        $this->assertSame('Title of @acme/plain', $this->named($this->installWidget('@acme/plain', 'plain.js', 'x', null)));
    }

    #[Test]
    public function a_key_the_catalog_lacks_shows_as_written(): void
    {
        $this->assertSame('q.name', $this->named($this->install(['x-grout' => ['name' => 'q.name']], '{}')));
    }

    #[Test]
    public function a_catalog_whose_bytes_changed_is_not_read(): void
    {
        $module = $this->install(['x-grout' => ['name' => 'q.name']], '{"q.name":"Ask"}');
        $path = "{$this->privateRoot}/authoring/".$module->files()->where('role', FileRole::Catalog)->sole()->stored_path;
        chmod($path, 0o644);
        file_put_contents($path, '{"q.name":"Tampered"}');

        $this->assertSame('Title of @acme/question', $this->named($module));
    }
}
