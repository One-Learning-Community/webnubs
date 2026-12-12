<?php

use App\Http\Controllers\ContentController;
use App\Http\Controllers\FrameController;
use App\Http\Controllers\Grout\AccessTokenController;
use App\Http\Controllers\Grout\AuthorController;
use App\Http\Controllers\Grout\AuthoringFileController;
use App\Http\Controllers\Grout\CompositionController;
use App\Http\Controllers\Grout\EventController;
use App\Http\Controllers\Grout\IncidentController;
use App\Http\Controllers\Grout\OperatorController;
use App\Http\Controllers\Grout\StateController;
use App\Http\Controllers\Grout\WidgetThemeController;
use App\Http\Middleware\AuthoringEnabled;
use App\Http\Middleware\GroutBearer;
use App\Http\Middleware\GroutContentSecurityPolicy;
use App\Http\Middleware\GroutFrameContentSecurityPolicy;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;

Route::middleware(GroutContentSecurityPolicy::class)->group(function () {
    Route::get('/', [ContentController::class, 'index'])->name('content.index');
    Route::get('/content/{content}', [ContentController::class, 'show'])->name('content.show');
    Route::get('/operator/content/{content}', [OperatorController::class, 'show'])->name('operator.content');

    // The composition pages (quick task 260928-g4h): the content list and one content
    // instance's widget list. Under the same CSP; off unless authoring is enabled (D-10).
    Route::middleware(AuthoringEnabled::class)->group(function () {
        Route::get('/author', [CompositionController::class, 'index'])->name('author.index');
        // The Widgets page: the host's theme per installed widget (WidgetThemeController).
        Route::get('/author/widgets', [WidgetThemeController::class, 'index'])->name('author.widgets');
        Route::get('/author/content/{content}', [CompositionController::class, 'show'])->name('author.compose');
        Route::get('/author/content/{content}/containers/{widget}', [CompositionController::class, 'container'])
            ->where('widget', '.+')
            ->name('author.container');
    });

    // The author page (D-05). Under the same CSP as every page; off unless authoring is enabled (D-10).
    Route::get('/author/content/{content}/widgets/{widget}', [AuthorController::class, 'show'])
        ->middleware(AuthoringEnabled::class)
        ->where('widget', '.+')
        ->name('author.widget.show');
});

// The author page's save (D-08) and its authoring files (D-06). JSON and file bytes, not pages,
// so outside the CSP group; in the web group for the session and CSRF. Off unless enabled (D-10).
Route::middleware(AuthoringEnabled::class)->group(function () {
    Route::put('/author/content/{content}/widgets/{widget}', [AuthorController::class, 'update'])
        ->middleware('throttle:grout')
        ->where('widget', '.+')
        ->name('author.widget.update');

    // The composition operations (quick task 260928-g4h). JSON, throttled like the save. A
    // widgetId travels in the body, never in these URLs.
    Route::middleware('throttle:grout')->group(function () {
        Route::post('/author/content', [CompositionController::class, 'store'])->name('author.content.store');
        Route::post('/author/content/{content}/widgets', [CompositionController::class, 'add'])->name('author.compose.add');
        Route::post('/author/content/{content}/publish', [CompositionController::class, 'publish'])->name('author.compose.publish');
        Route::post('/author/content/{content}/discard', [CompositionController::class, 'discard'])->name('author.compose.discard');
        Route::post('/author/content/{content}/move', [CompositionController::class, 'move'])->name('author.compose.move');
        Route::post('/author/content/{content}/duplicate', [CompositionController::class, 'duplicate'])->name('author.compose.duplicate');
        Route::post('/author/content/{content}/rename', [CompositionController::class, 'rename'])->name('author.compose.rename');
        Route::post('/author/content/{content}/remove', [CompositionController::class, 'remove'])->name('author.compose.remove');
        Route::put('/author/content/{content}/container', [CompositionController::class, 'updateContainer'])->name('author.compose.container');
        Route::put('/author/widgets/theme', [WidgetThemeController::class, 'update'])->name('author.widgets.theme');
    });

    // Identity, never a path: a module id, a closed role set (never the element manifest), a
    // locale or `-`, and the row's 16-hex digest.
    Route::get('/author/files/{module}/{role}/{locale}/{digest}', AuthoringFileController::class)
        ->where([
            'module' => '[0-9]+',
            'role' => 'form-schema|catalog|migrations',
            'locale' => '-|[a-z]{2,3}(-[A-Za-z0-9]{1,8})*',
            'digest' => '[0-9a-f]{16}',
        ])
        ->name('author.file');
});

// The framed content page (the frame-isolation spec): its own policy, and not found unless
// GROUT_ISOLATION=frame.
Route::get('/content/{content}/frame', [FrameController::class, 'show'])
    ->middleware(GroutFrameContentSecurityPolicy::class)
    ->name('content.frame');

// The adapter's endpoints (public/grout/adapter.js), for grout-host's own page and for any page
// running grout-embed.js. BEARER ONLY: no session and no CSRF, because nothing ambient authenticates
// them; GroutBearer scopes each request to one learner and one content instance. `{widget}` admits
// slashes: ENVELOPE-007 bounds no widgetId characters.
Route::middleware(['throttle:grout', GroutBearer::class])
    ->withoutMiddleware([StartSession::class, ShareErrorsFromSession::class, PreventRequestForgery::class])
    ->group(function () {
        Route::get('/grout/state/{content}/{widget}', [StateController::class, 'show'])
            ->where('widget', '.+')
            ->name('grout.state.show');
        Route::put('/grout/state/{content}/{widget}', [StateController::class, 'update'])
            ->where('widget', '.+')
            ->name('grout.state.update');
        Route::post('/grout/events', [EventController::class, 'store'])->name('grout.events.store');
        Route::post('/grout/incidents', [IncidentController::class, 'store'])->name('grout.incidents.store');
    });

// A fresh bearer token for the session's learner (AccessTokenController): session + CSRF, like any
// same-origin write.
Route::post('/grout/tokens', [AccessTokenController::class, 'store'])
    ->middleware('throttle:grout')
    ->name('grout.tokens.store');
