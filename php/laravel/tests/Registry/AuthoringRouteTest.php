<?php

namespace Tests\Registry;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Registry\AuthoringFiles;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;

/** The package's route for an installed widget's authoring files: opt-in, identity only, verified bytes. */
final class AuthoringRouteTest extends PackageTestCase
{
    use InstallsDistributions;

    protected function defineEnvironment($app): void
    {
        parent::defineEnvironment($app);

        $app['config']->set('app.key', 'base64:'.base64_encode(str_repeat('k', 32)));
        $app['config']->set('webnubs.authoring.routes', $this->routesOn());
    }

    protected function routesOn(): bool
    {
        return true;
    }

    private InstalledModule $module;

    private string $schema;

    private string $migrations;

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpDistributionRoots();
        $this->write('w.js', 'export const w = 1;');
        $this->schema = $this->write('form-schema.json', self::schemaJson(1));
        $this->write('en.json', '{"a":"A"}');
        $this->migrations = $this->write('migrations.js', 'export const migrations = [];');
        $this->write('custom-elements.json', self::elementManifest());
        $this->write('authoring.js', 'export const customFields = {};');
        $this->module = $this->installListed([self::descriptor('@acme/w', 'w.js', [
            'elementManifest' => 'custom-elements.json', 'formSchema' => 'form-schema.json',
            'catalogs' => ['en' => 'en.json'], 'migrations' => 'migrations.js',
            'authoring' => ['module' => 'authoring.js', 'elements' => ['acme-spot-field']],
        ])])[0];
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();

        parent::tearDown();
    }

    private function row(FileRole $role, string $locale = ''): InstalledModuleFile
    {
        return InstalledModuleFile::where('installed_module_id', $this->module->id)->where('role', $role->value)->where('locale', $locale)->sole();
    }

    private function url(FileRole $role, string $locale = ''): string
    {
        return $this->app->make(AuthoringFiles::class)->url($this->row($role, $locale));
    }

    #[Test]
    public function the_url_names_a_row_by_identity_and_its_digest(): void
    {
        $row = $this->row(FileRole::FormSchema);

        $this->assertSame(
            url("/webnubs/authoring/{$this->module->id}/form-schema/-/".AuthoringFiles::digest($row)),
            $this->url(FileRole::FormSchema),
        );
        $this->assertStringContainsString('/en/', $this->url(FileRole::Catalog, 'en'));
    }

    #[Test]
    public function each_role_is_served_verbatim_with_its_type_and_an_immutable_private_cache(): void
    {
        foreach ([
            [FileRole::FormSchema, '', $this->schema, 'application/json; charset=utf-8'],
            [FileRole::Catalog, 'en', '{"a":"A"}', 'application/json; charset=utf-8'],
            [FileRole::Migrations, '', $this->migrations, 'text/javascript; charset=utf-8'],
            [FileRole::AuthoringModule, '', 'export const customFields = {};', 'text/javascript; charset=utf-8'],
        ] as [$role, $locale, $bytes, $type]) {
            $response = $this->get($this->url($role, $locale))->assertOk();

            $this->assertSame($bytes, $response->getContent());
            $this->assertSame($type, $response->headers->get('Content-Type'));
            $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
            $cache = $response->headers->get('Cache-Control');
            foreach (['private', 'max-age=31536000', 'immutable'] as $part) {
                $this->assertStringContainsString($part, $cache);
            }
        }
    }

    #[Test]
    public function a_url_that_is_not_a_row_identity_is_not_found(): void
    {
        $hex = AuthoringFiles::digest($this->row(FileRole::FormSchema));
        $id = $this->module->id;

        foreach ([
            "/webnubs/authoring/{$id}/form-schema/-/0000000000000000",
            "/webnubs/authoring/{$id}/element-manifest/-/{$hex}",
            "/webnubs/authoring/{$id}/module/-/{$hex}",
            "/webnubs/authoring/{$id}/catalog/fr/{$hex}",
            "/webnubs/authoring/99999/form-schema/-/{$hex}",
            "/webnubs/authoring/{$id}/form-schema/-/..%2F..%2F..%2F.env",
            "/webnubs/authoring/{$id}/form-schema/-/".strtoupper($hex),
        ] as $url) {
            $this->get($url)->assertNotFound();
        }
    }

    #[Test]
    public function bytes_that_no_longer_match_the_install_record_are_never_served(): void
    {
        $url = $this->url(FileRole::FormSchema);
        file_put_contents("{$this->privateRoot}/authoring/".$this->row(FileRole::FormSchema)->stored_path, '{"tampered":true}');

        $response = $this->get($url)->assertStatus(503);

        $this->assertStringContainsString('does not match its install record', $response->getContent());
        $this->assertStringNotContainsString('tampered', $response->getContent());
        $this->assertStringNotContainsString($this->privateRoot, $response->getContent());
    }
}
