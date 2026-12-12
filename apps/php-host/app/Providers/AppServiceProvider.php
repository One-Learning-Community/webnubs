<?php

namespace App\Providers;

use App\Grout\Access\AccessTokens;
use App\Grout\Authoring\AuthoringFiles;
use App\Grout\Authoring\WidgetName;
use App\Grout\Authoring\ContentCheck;
use App\Grout\Authoring\MigrationRunner;
use App\Grout\Authoring\StructureCheck;
use App\Grout\Csp\CspNonce;
use App\Grout\Installer\FormSchemaGate;
use App\Grout\Installer\ModuleInstaller;
use App\Grout\Learner\LearnerResolver;
use App\Grout\Learner\RequestLearnerResolver;
use App\Grout\Learner\SessionLearnerResolver;
use App\Grout\Runtime\RuntimeBuilds;
use App\Grout\State\AdapterConfiguration;
use App\Grout\State\StateStore;
use App\Grout\Support\NodeBinary;
use App\Grout\Viewer\HostAsset;
use App\Grout\Viewer\ImportMap;
use App\Grout\Viewer\Isolation;
use App\Grout\Viewer\SubresourceIntegrity;
use App\Grout\Viewer\SubstrateClaims;
use App\Grout\Viewer\ViewerConfiguration;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\View;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->scoped(CspNonce::class);

        // The form schema install gate runs the workspace's @webnubs/form-schema with node. Only
        // an install that lists a form schema calls it.
        $this->app->bind(FormSchemaGate::class, fn () => new FormSchemaGate(
            base_path('scripts/check-form-schema.mjs'),
            (string) config('grout.workspace'),
        ));

        $this->app->bind(ModuleInstaller::class, fn ($app) => new ModuleInstaller(
            public_path(config('grout.public_path')),
            config('grout.widgets_dir'),
            config('grout.install_staging'),
            config('grout.authoring_root'),
            $app->make(FormSchemaGate::class),
        ));

        $this->app->bind(RuntimeBuilds::class, fn () => new RuntimeBuilds(
            public_path(config('grout.public_path')),
            config('grout.runtime_dir'),
            config('grout.runtime_record'),
            config('grout.runtime_staging'),
        ));

        // The author page's build (`grout:studio`): a second RuntimeBuilds over its own
        // directory, record and staging, published exactly as the runtime is.
        $this->app->bind('grout.studio.builds', fn () => new RuntimeBuilds(
            public_path(config('grout.public_path')),
            config('grout.studio_dir'),
            config('grout.studio_record'),
            config('grout.studio_staging'),
        ));

        // Resolved from config on each resolution, so a test's authoring_root override applies.
        $this->app->bind(AuthoringFiles::class, fn () => new AuthoringFiles((string) config('grout.authoring_root')));

        // FORM-043: the name a widget is shown by, memoised for one request.
        $this->app->scoped(WidgetName::class, fn ($app) => new WidgetName($app->make(AuthoringFiles::class)));

        // The author page's save re-runs the browser's needs-attention derivation and validator
        // in node (FORM-026, MIGRATE-044). Only a save calls it.
        // Which node that is: GROUT_NODE, else the one a build command recorded, else PATH.
        $this->app->bind(NodeBinary::class, fn () => new NodeBinary(
            (string) config('grout.node_record'),
            config('grout.node'),
        ));

        $this->app->bind(ContentCheck::class, function ($app) {
            ['binary' => $binary, 'reason' => $reason] = $app->make(NodeBinary::class)->resolve();

            return new ContentCheck(
                base_path('scripts/check-content.mjs'),
                (string) config('grout.workspace'),
                node: $binary,
                nodeReason: $reason,
            );
        });

        // The composition page's whole-envelope check (quick task 260928-g4h): content-validate's
        // validateEnvelopeStructure and the viewer's checkGates, in node, bound exactly as
        // ContentCheck is. Only a composition write calls it.
        $this->app->bind(StructureCheck::class, function ($app) {
            ['binary' => $binary, 'reason' => $reason] = $app->make(NodeBinary::class)->resolve();

            return new StructureCheck(
                base_path('scripts/check-structure.mjs'),
                (string) config('grout.workspace'),
                node: $binary,
                nodeReason: $reason,
            );
        });

        // The author page's open path (openEntry over the records recordsFrom takes), run with
        // node under its permission model. The conformance adapters call it; the same node
        // resolution as ContentCheck.
        $this->app->bind(MigrationRunner::class, function ($app) {
            ['binary' => $binary, 'reason' => $reason] = $app->make(NodeBinary::class)->resolve();

            return new MigrationRunner(
                base_path('scripts/run-migrations.mjs'),
                resource_path('studio'),
                (string) config('grout.workspace'),
                node: $binary,
                nodeReason: $reason,
            );
        });

        // Scoped: each request hashes each file it serves at most once (INTEGRITY-004).
        $this->app->scoped(SubresourceIntegrity::class);
        $this->app->scoped(HostAsset::class, fn ($app) => new HostAsset(
            public_path(config('grout.public_path')),
            asset(config('grout.public_path')),
            $app->make(SubresourceIntegrity::class),
        ));

        $this->app->bind(ImportMap::class, fn ($app) => new ImportMap(
            config('grout.runtime_modules'),
            config('grout.public_path'),
            $app->make(RuntimeBuilds::class),
            $app->make(HostAsset::class),
            $app->make(SubresourceIntegrity::class),
        ));

        $this->app->bind(SubstrateClaims::class, fn () => new SubstrateClaims(config('grout.runtime_modules')));

        $this->app->bind(ViewerConfiguration::class, fn () => new ViewerConfiguration(
            config('grout.public_path'),
        ));

        // Read at construction, so a capacity below STATE-010's floor fails the first
        // request that needs the store rather than being declared to a viewer.
        $this->app->bind(StateStore::class, fn () => new StateStore(
            (int) config('grout.persistence.capacity_bytes'),
            (string) config('grout.persistence.capacity_provenance'),
            4 * (int) config('grout.persistence.capacity_bytes'),
        ));

        // THE SEAM. A request's learner is its bearer token's; otherwise the PAGE learner, which a
        // platform with authenticated users replaces by re-giving this one contextual binding.
        $this->app->bind(LearnerResolver::class, RequestLearnerResolver::class);
        $this->app->when(RequestLearnerResolver::class)->needs(LearnerResolver::class)->give(SessionLearnerResolver::class);

        $this->app->bind(AdapterConfiguration::class);

        // Bearer tokens for the state, events and incidents endpoints (the frame-isolation spec).
        $this->app->singleton(AccessTokens::class, fn () => new AccessTokens(
            (int) config('grout.token_ttl'),
            (int) config('grout.token_refresh_grace'),
        ));
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Every view gets the response's CSP nonce as $cspNonce, for its own <style> blocks.
        // The policies allow no 'unsafe-inline' for styles (the viewer needs none: it adopts a
        // constructed sheet inside its own shadow root), so an inline style block without the
        // nonce is refused. One scoped instance per request, shared with the CSP middleware.
        View::composer('*', fn ($view) => $view->with('cspNonce', $this->app->make(CspNonce::class)->value()));

        // A bad GROUT_ISOLATION fails every request, not only the framed ones.
        Isolation::current();

        RateLimiter::for('grout', fn (Request $request) => Limit::perMinute(
            (int) config('grout.persistence.requests_per_minute'),
        )->by($request->ip()));
    }
}
