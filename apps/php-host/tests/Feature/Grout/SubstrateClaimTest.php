<?php

namespace Tests\Feature\Grout;

use App\Grout\Viewer\SubstrateClaims;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * MODULE-003 and MODULE-004: for each widget substrate the host supplies, the host publishes the
 * version range and its conformance claim records the versions at both ends that the suite ran
 * against. The figures are the active build's runtime.json (@webnubs/host-runtime), the file the
 * import map is built from, so there is one place to change.
 */
class SubstrateClaimTest extends TestCase
{
    use RefreshDatabase;

    #[Test]
    public function the_claim_records_lit_and_solid_each_with_a_range_and_both_ends(): void
    {
        $claims = app(SubstrateClaims::class)->all();

        $this->assertSame(['lit', 'solid-js'], array_column($claims, 'specifier'));
        foreach ($claims as $claim) {
            $this->assertNotSame('', $claim['range']);
            $this->assertNotSame('', $claim['lowest']);
            $this->assertNotSame('', $claim['highest']);
        }
    }

    #[Test]
    public function the_claim_reads_the_active_build_and_holds_no_figures_of_its_own(): void
    {
        $manifest = self::runtimeManifest();
        $manifest['substrates'][0] = ['specifier' => 'lit', 'range' => '^9.0.0', 'lowest' => '9.0.0', 'highest' => '9.1.0'];
        file_put_contents(
            "{$this->runtimeRoot}/public/runtime/".self::RUNTIME_BUILD.'/runtime.json',
            json_encode($manifest),
        );

        $this->assertSame(
            ['specifier' => 'lit', 'range' => '^9.0.0', 'lowest' => '9.0.0', 'highest' => '9.1.0'],
            app(SubstrateClaims::class)->all()[0],
        );
    }

    #[Test]
    public function the_published_figures_agree_with_the_versions_the_workspace_pins(): void
    {
        $catalog = file_get_contents(base_path('../../pnpm-workspace.yaml'));

        foreach (app(SubstrateClaims::class)->all() as $claim) {
            $this->assertSame(1, preg_match('/^  '.preg_quote($claim['specifier'], '/').': (\S+)$/m', $catalog, $m), $claim['specifier']);
            $this->assertSame($m[1], $claim['highest'], "{$claim['specifier']}: the highest end is the version the host supplies");
            $this->assertSame($m[1], $claim['lowest'], "{$claim['specifier']}: the lowest end is the version the host supplies");
        }
    }

    #[Test]
    public function the_operator_view_shows_each_substrate_with_its_range_and_both_ends(): void
    {
        $this->seed(DemoContentSeeder::class);

        $response = $this->get('/operator/content/estimation-demo')->assertOk();

        $response->assertSee('Widget substrates');
        foreach (app(SubstrateClaims::class)->all() as $claim) {
            $response->assertSee('data-substrate="'.$claim['specifier'].'"', escape: false);
            $response->assertSeeTextInOrder([$claim['specifier'], $claim['range'], $claim['lowest'], $claim['highest']]);
        }
    }

    #[Test]
    public function the_range_contains_both_tested_ends(): void
    {
        foreach (app(SubstrateClaims::class)->all() as $claim) {
            // No semver library is installed here, and today every range is one exact version, so
            // containment is equality. A wider range needs a real check in the same commit.
            $this->assertMatchesRegularExpression('/^\d+\.\d+\.\d+$/', $claim['range'], "{$claim['specifier']}: only an exact version is checked here");
            $this->assertSame($claim['range'], $claim['lowest'], $claim['specifier']);
            $this->assertSame($claim['range'], $claim['highest'], $claim['specifier']);
        }
    }
}
