<?php

namespace WebNubs\Laravel;

use Illuminate\Support\ServiceProvider;
use WebNubs\Laravel\Console\InstallCommand;
use WebNubs\Laravel\Console\ManifestCommand;
use WebNubs\Laravel\Registry\AuthoringFiles;
use WebNubs\Laravel\Registry\FormSchemaGate;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Placement\PlacementFactory;
use WebNubs\Laravel\Registry\WidgetInstaller;
use WebNubs\Laravel\Validation\Envelope\EnvelopeCheck;
use WebNubs\Laravel\Validation\FormSchema\FormSchemaCheck;
use WebNubs\Laravel\Validation\NeedsAttention;
use WebNubs\Laravel\Validation\Settings\SettingsCheck;

/**
 * Binds the package's checks into the container. Each one is a plain class that holds no
 * per-request state, so each is a singleton; they can equally be constructed with `new`.
 */
final class WebNubsServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../config/webnubs.php', 'webnubs');
        // mergeConfigFrom is shallow: a host that published `registry` before a key existed would
        // lose that key's default. Put the package's registry defaults under the host's.
        $defaults = require __DIR__.'/../config/webnubs.php';
        $config = $this->app['config'];
        $config->set('webnubs.registry', array_replace($defaults['registry'], (array) $config->get('webnubs.registry', [])));

        $this->app->singleton(SettingsCheck::class);
        $this->app->singleton(EnvelopeCheck::class);
        $this->app->singleton(FormSchemaCheck::class);
        $this->app->singleton(NeedsAttention::class);

        $this->app->bind(Installer::class, fn ($app) => new Installer(
            $app->make(PlacementFactory::class),
            $app->make(FormSchemaGate::class),
            $app['config']->get('webnubs.registry'),
        ));

        $this->app->bind(WidgetInstaller::class, fn ($app) => new WidgetInstaller(
            $app->make(Installer::class),
            $app['config']->get('webnubs.registry'),
        ));

        $this->app->bind(AuthoringFiles::class, fn ($app) => new AuthoringFiles(
            $app['filesystem']->disk($app['config']->get('webnubs.registry.authoring_disk')),
            (string) $app['config']->get('webnubs.registry.authoring_prefix'),
        ));
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/../database/migrations');

        if ($this->app->runningInConsole()) {
            $this->commands([InstallCommand::class, ManifestCommand::class]);

            $this->publishes([__DIR__.'/../config/webnubs.php' => config_path('webnubs.php')], 'webnubs-config');
            $this->publishes([__DIR__.'/../database/migrations' => database_path('migrations')], 'webnubs-migrations');
        }
    }
}
