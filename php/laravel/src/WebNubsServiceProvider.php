<?php

namespace WebNubs\Laravel;

use Illuminate\Support\Facades\Blade;
use Illuminate\Support\ServiceProvider;
use WebNubs\Laravel\Authoring\WidgetCatalog;
use WebNubs\Laravel\Authoring\WidgetName;
use WebNubs\Laravel\Delivery\Access\AccessTokens;
use WebNubs\Laravel\Delivery\Access\EloquentAccessTokens;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Events\EloquentEventSink;
use WebNubs\Laravel\Delivery\Events\EventSink;
use WebNubs\Laravel\Delivery\Http\EventIntake;
use WebNubs\Laravel\Delivery\Http\LearnerScope;
use WebNubs\Laravel\Delivery\Incidents\EloquentIncidentLog;
use WebNubs\Laravel\Delivery\Incidents\IncidentLog;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Page\CspNonce;
use WebNubs\Laravel\Delivery\Page\HostThemes;
use WebNubs\Laravel\Delivery\Page\NoHostThemes;
use WebNubs\Laravel\Delivery\Page\PageRenders;
use WebNubs\Laravel\Delivery\Page\PlayerEndpoints;
use WebNubs\Laravel\Delivery\Page\PlayerPage;
use WebNubs\Laravel\Delivery\Page\RandomCspNonce;
use WebNubs\Laravel\Delivery\Page\RouteEndpoints;
use WebNubs\Laravel\Delivery\Page\RuntimeImportMap;
use WebNubs\Laravel\Delivery\State\EloquentStateStore;
use WebNubs\Laravel\Delivery\State\StateStore;
use WebNubs\Laravel\Delivery\Support\MissingBinding;
use WebNubs\Laravel\Console\InstallCommand;
use WebNubs\Laravel\Console\IntegrityCommand;
use WebNubs\Laravel\Console\ManifestCommand;
use WebNubs\Laravel\Console\OutdatedCommand;
use WebNubs\Laravel\Console\UninstallCommand;
use WebNubs\Laravel\Console\PlayerCommand;
use WebNubs\Laravel\Console\RuntimeCommand;
use WebNubs\Laravel\Delivery\ExternalsCheck;
use WebNubs\Laravel\Delivery\Prebuilt\ActiveSets;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSet;
use WebNubs\Laravel\Registry\AuthoringFiles;
use WebNubs\Laravel\Registry\Uninstaller;
use WebNubs\Laravel\Registry\FormSchemaGate;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Remote\Outdated;
use WebNubs\Laravel\Registry\Remote\PackageRegistry;
use WebNubs\Laravel\Registry\Remote\RegistryInstaller;
use WebNubs\Laravel\Registry\Remote\Sources;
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

        $config->set('webnubs.authoring', array_replace($defaults['authoring'], (array) $config->get('webnubs.authoring', [])));
        $config->set('webnubs.delivery', array_replace($defaults['delivery'], (array) $config->get('webnubs.delivery', [])));

        $sources = (array) $config->get('webnubs.sources', []);
        $config->set('webnubs.sources', [
            'default' => array_replace($defaults['sources']['default'], (array) ($sources['default'] ?? [])),
            'scopes' => (array) ($sources['scopes'] ?? $defaults['sources']['scopes']),
        ]);

        $this->registerDelivery();

        $this->app->singleton(SettingsCheck::class);
        $this->app->singleton(EnvelopeCheck::class);
        $this->app->singleton(FormSchemaCheck::class);
        $this->app->singleton(NeedsAttention::class);
        $this->app->scoped(WidgetCatalog::class);
        $this->app->scoped(WidgetName::class);

        $this->app->singleton(Sources::class, fn ($app) => new Sources($app['config']->get('webnubs.sources')));
        $this->app->bind(PackageRegistry::class, fn ($app) => new PackageRegistry(
            $app->make(Sources::class),
            $app->make(\Illuminate\Http\Client\Factory::class),
            $app['config']->get('webnubs.registry'),
        ));

        $this->app->bind(Outdated::class, fn ($app) => new Outdated($app->make(PackageRegistry::class)));
        $this->app->bind(RegistryInstaller::class, fn ($app) => new RegistryInstaller(
            $app->make(PackageRegistry::class),
            $app->make(Installer::class),
            $app->make(ActiveSets::class),
            $app->make(ExternalsCheck::class),
            $app['config']->get('webnubs.registry'),
        ));

        $this->app->bind(Installer::class, fn ($app) => new Installer(
            $app->make(PlacementFactory::class),
            $app->make(FormSchemaGate::class),
            $app['config']->get('webnubs.registry'),
            $app->make(ExternalsCheck::class),
        ));

        $this->app->bind(PrebuiltSet::class, fn ($app) => new PrebuiltSet(
            $app->make(PlacementFactory::class),
            $app->make(ExternalsCheck::class),
            $app->make(ActiveSets::class),
            $app['config']->get('webnubs.registry'),
        ));

        $this->app->bind(WidgetInstaller::class, fn ($app) => new WidgetInstaller(
            $app->make(Installer::class),
            $app['config']->get('webnubs.registry'),
        ));

        $this->app->bind(Uninstaller::class, fn ($app) => new Uninstaller(
            $app->make(PlacementFactory::class),
            $app['config']->get('webnubs.registry'),
        ));

        $this->app->bind(AuthoringFiles::class, fn ($app) => new AuthoringFiles(
            $app['filesystem']->disk($app['config']->get('webnubs.registry.authoring_disk')),
            (string) $app['config']->get('webnubs.registry.authoring_prefix'),
        ));
    }

    /**
     * The delivery contracts. The host binds `ContentResolver` and `LearnerResolver`; until it does,
     * resolving either throws an error that names the interface. The rest default to Eloquent.
     */
    private function registerDelivery(): void
    {
        $this->app->scopedIf(ActiveSets::class);
        $this->app->scopedIf(RuntimeImportMap::class);
        $this->app->scopedIf(PlayerPage::class);
        $this->app->scopedIf(PageRenders::class);
        $this->app->scopedIf(CspNonce::class, RandomCspNonce::class);
        $this->app->bindIf(HostThemes::class, NoHostThemes::class);
        $this->app->bindIf(PlayerEndpoints::class, RouteEndpoints::class);
        $this->app->bindIf(ExternalsCheck::class, fn ($app) => new ExternalsCheck($app->make(ActiveSets::class)));

        $this->app->bindIf(ContentResolver::class, fn () => throw MissingBinding::for(ContentResolver::class));
        $this->app->bindIf(LearnerResolver::class, fn () => throw MissingBinding::for(LearnerResolver::class));

        $this->app->bindIf(StateStore::class, function ($app) {
            $capacity = (int) $app['config']->get('webnubs.delivery.capacity_bytes');

            return new EloquentStateStore(
                $capacity,
                (string) $app['config']->get('webnubs.delivery.capacity_provenance'),
                4 * $capacity,
                $app->make(IncidentLog::class),
            );
        });
        $this->app->bindIf(EventSink::class, EloquentEventSink::class);
        $this->app->bindIf(IncidentLog::class, EloquentIncidentLog::class);
        $this->app->bindIf(AccessTokens::class, fn ($app) => new EloquentAccessTokens(
            (int) $app['config']->get('webnubs.delivery.token_ttl'),
            (int) $app['config']->get('webnubs.delivery.token_refresh_grace'),
        ));
        $this->app->bindIf(EventIntake::class, fn ($app) => new EventIntake(
            $app->make(LearnerScope::class),
            $app->make(EventSink::class),
            (int) $app['config']->get('webnubs.delivery.max_event_bytes'),
        ));
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/../database/migrations');
        $this->loadViewsFrom(__DIR__.'/../resources/views', 'webnubs');
        Blade::componentNamespace('WebNubs\\Laravel\\Delivery\\View', 'webnubs');

        if ($this->app['config']->get('webnubs.authoring.routes')) {
            $this->loadRoutesFrom(__DIR__.'/../routes/authoring.php');
        }

        if ($this->app['config']->get('webnubs.delivery.routes')) {
            $this->loadRoutesFrom(__DIR__.'/../routes/delivery.php');
        }

        if ($this->app->runningInConsole()) {
            $this->commands([InstallCommand::class, IntegrityCommand::class, ManifestCommand::class, OutdatedCommand::class, UninstallCommand::class, RuntimeCommand::class, PlayerCommand::class]);

            $this->publishes([__DIR__.'/../config/webnubs.php' => config_path('webnubs.php')], 'webnubs-config');
            $this->publishes([__DIR__.'/../database/migrations' => database_path('migrations')], 'webnubs-migrations');
        }
    }
}
