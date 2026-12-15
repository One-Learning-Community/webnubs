<?php

namespace Tests\Registry;

use Closure;
use Illuminate\Http\Request;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;

/** The host guards the authoring route with its own middleware: the package adds none of its own auth. */
final class AuthoringRouteMiddlewareTest extends PackageTestCase
{
    use InstallsDistributions;

    protected function defineEnvironment($app): void
    {
        parent::defineEnvironment($app);

        $app['config']->set('webnubs.authoring.routes', true);
        $app['config']->set('webnubs.authoring.middleware', [DenyAuthoringRoute::class]);
    }

    #[Test]
    public function the_configured_middleware_runs_before_the_controller(): void
    {
        $this->setUpDistributionRoots();
        $this->write('w.js', 'export const w = 1;');
        $this->write('form-schema.json', self::schemaJson(1));
        $module = $this->installListed([self::descriptor('@acme/w', 'w.js', ['formSchema' => 'form-schema.json'])])[0];
        $row = InstalledModuleFile::where('installed_module_id', $module->id)->where('role', FileRole::FormSchema->value)->sole();

        $this->get("/webnubs/authoring/{$module->id}/form-schema/-/".substr($row->stored_path, 0, 16))->assertForbidden();

        $this->tearDownDistributionRoots();
    }
}

final class DenyAuthoringRoute
{
    public function handle(Request $request, Closure $next): mixed
    {
        return response('no', 403);
    }
}
