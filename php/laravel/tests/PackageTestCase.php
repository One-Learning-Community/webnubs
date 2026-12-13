<?php

namespace Tests;

use Orchestra\Testbench\TestCase;
use WebNubs\Laravel\WebNubsServiceProvider;

abstract class PackageTestCase extends TestCase
{
    protected function getPackageProviders($app): array
    {
        return [WebNubsServiceProvider::class];
    }

    protected function defineEnvironment($app): void
    {
        $app['config']->set('database.default', 'testing');
        $app['config']->set('database.connections.testing', [
            'driver' => 'sqlite',
            'database' => ':memory:',
            'prefix' => '',
            'foreign_key_constraints' => true,
        ]);
    }

    protected function defineDatabaseMigrations(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/../database/migrations');
    }
}
