<?php

namespace Tests\Console;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use Tests\Registry\InstallsDistributions;
use WebNubs\Laravel\Registry\Models\InstalledModule;

final class UninstallCommandTest extends PackageTestCase
{
    use InstallsDistributions;

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpDistributionRoots();
        $this->write('w.js', 'export const w = 1;');
        $this->installListed([self::descriptor('@acme/w', 'w.js')]);
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();

        parent::tearDown();
    }

    #[Test]
    public function it_asks_then_removes_the_widget(): void
    {
        $this->artisan('webnubs:uninstall', ['name' => '@acme/w'])
            ->expectsConfirmation('Remove @acme/w, 1 installed version?', 'yes')
            ->expectsOutputToContain('Removed @acme/w')
            ->assertSuccessful();

        $this->assertSame(0, InstalledModule::count());
    }

    #[Test]
    public function saying_no_removes_nothing(): void
    {
        $this->artisan('webnubs:uninstall', ['name' => '@acme/w'])
            ->expectsConfirmation('Remove @acme/w, 1 installed version?', 'no')
            ->expectsOutputToContain('Nothing was removed.')
            ->assertSuccessful();

        $this->assertSame(1, InstalledModule::count());
    }

    #[Test]
    public function force_asks_nothing(): void
    {
        $this->artisan('webnubs:uninstall', ['name' => '@acme/w', '--force' => true])->assertSuccessful();

        $this->assertSame(0, InstalledModule::count());
    }

    #[Test]
    public function one_version_goes_by_its_hash(): void
    {
        $old = InstalledModule::sole();
        $this->write('w.js', 'export const w = 2;');
        $this->installListed([self::descriptor('@acme/w', 'w.js')]);

        $this->artisan('webnubs:uninstall', ['name' => '@acme/w', '--integrity' => (string) $old->integrity, '--force' => true])
            ->assertSuccessful();

        $this->assertSame(1, InstalledModule::count());
        $this->assertNull(InstalledModule::find($old->id));
    }

    #[Test]
    public function a_refusal_is_printed_and_fails(): void
    {
        $this->artisan('webnubs:uninstall', ['name' => '@acme/nope', '--force' => true])
            ->expectsOutputToContain('No widget named "@acme/nope"')
            ->assertFailed();

        $this->assertSame(1, InstalledModule::count());
    }

    #[Test]
    public function without_a_terminal_and_without_force_it_refuses_instead_of_pretending(): void
    {
        $this->artisan('webnubs:uninstall', ['name' => '@acme/w', '--no-interaction' => true])
            ->expectsOutputToContain('--force')
            ->assertFailed();

        $this->assertSame(1, InstalledModule::count());
    }
}
