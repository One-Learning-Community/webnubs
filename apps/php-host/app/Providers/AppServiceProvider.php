<?php

namespace App\Providers;

use App\Grout\Authoring\AuthoringFiles;
use App\Grout\Authoring\MigrationRunner;
use App\Grout\Authoring\WidgetName;
use App\Grout\ContentInstanceResolver;
use App\Grout\Runtime\RuntimeBuilds;
use App\Grout\Support\NodeBinary;
use App\Grout\Viewer\HostAsset;
use App\Grout\WidgetThemeHostThemes;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\View;
use Illuminate\Support\ServiceProvider;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Learner\SessionLearnerResolver;
use WebNubs\Laravel\Delivery\Page\CspNonce;
use WebNubs\Laravel\Delivery\Page\HostThemes;
use WebNubs\Laravel\Registry\AuthoringFiles as RegistryAuthoringFiles;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // The author page's build (`grout:studio`): a RuntimeBuilds over its own directory, record
        // and staging.
        $this->app->bind('grout.studio.builds', fn () => new RuntimeBuilds(
            public_path(config('grout.public_path')),
            config('grout.studio_dir'),
            config('grout.studio_record'),
            config('grout.studio_staging'),
        ));

        // The author page's reading of authoring files: the registry's, plus the route's URL.
        $this->app->bind(AuthoringFiles::class, fn ($app) => new AuthoringFiles($app->make(RegistryAuthoringFiles::class)));

        // FORM-043: the name a widget is shown by, memoised for one request.
        $this->app->scoped(WidgetName::class, fn ($app) => new WidgetName($app->make(AuthoringFiles::class)));

        // The server-side migration runner is the one place this host still runs node. Which node
        // that is: GROUT_NODE, else the one a build command recorded, else PATH. The install gate,
        // the save check and the structure check are webnubs/laravel's, resolved by the container.
        $this->app->bind(NodeBinary::class, fn () => new NodeBinary(
            (string) config('grout.node_record'),
            config('grout.node'),
        ));

        // The editor's open path (openEntry over the records recordsFrom takes, from
        // @webnubs/editor's built open.js), run with node under its permission model. The
        // conformance adapters call it.
        $this->app->bind(MigrationRunner::class, function ($app) {
            ['binary' => $binary, 'reason' => $reason] = $app->make(NodeBinary::class)->resolve();

            return new MigrationRunner(
                base_path('scripts/run-migrations.mjs'),
                (string) config('grout.workspace'),
                node: $binary,
                nodeReason: $reason,
            );
        });

        // Page scripts that ship with this app (author-index.js), versioned by their bytes.
        $this->app->scoped(HostAsset::class, fn () => new HostAsset(
            public_path(config('grout.public_path')),
            asset(config('grout.public_path')),
        ));

        // The seams webnubs/laravel's learner delivery asks of its host: what a content id means,
        // who the learner is (anonymous, one per browser session; a platform with authenticated
        // users binds its own), and the host's theme per widget.
        $this->app->bind(ContentResolver::class, ContentInstanceResolver::class);
        $this->app->bind(LearnerResolver::class, SessionLearnerResolver::class);
        $this->app->bind(HostThemes::class, WidgetThemeHostThemes::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Every view gets the response's CSP nonce as $cspNonce, for its own <style> blocks.
        // The policies allow no 'unsafe-inline' for styles (the viewer needs none: it adopts a
        // constructed sheet inside its own shadow root), so an inline style block without the
        // nonce is refused. One scoped instance per request, shared with the package's policy.
        View::composer('*', fn ($view) => $view->with('cspNonce', $this->app->make(CspNonce::class)->value()));

        RateLimiter::for('grout', fn (Request $request) => Limit::perMinute(
            (int) config('grout.requests_per_minute'),
        )->by($request->ip()));
    }
}
