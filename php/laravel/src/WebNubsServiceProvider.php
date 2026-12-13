<?php

namespace WebNubs\Laravel;

use Illuminate\Support\ServiceProvider;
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

        $this->app->singleton(SettingsCheck::class);
        $this->app->singleton(EnvelopeCheck::class);
        $this->app->singleton(FormSchemaCheck::class);
        $this->app->singleton(NeedsAttention::class);
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/../database/migrations');

        if ($this->app->runningInConsole()) {
            $this->publishes([__DIR__.'/../config/webnubs.php' => config_path('webnubs.php')], 'webnubs-config');
            $this->publishes([__DIR__.'/../database/migrations' => database_path('migrations')], 'webnubs-migrations');
        }
    }
}
