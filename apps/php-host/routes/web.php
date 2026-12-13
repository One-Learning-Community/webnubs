<?php

use App\Http\Controllers\ContentController;
use App\Http\Controllers\Grout\AuthorController;
use App\Http\Controllers\Grout\AuthoringFileController;
use App\Http\Controllers\Grout\CompositionController;
use App\Http\Controllers\Grout\OperatorController;
use App\Http\Controllers\Grout\WidgetThemeController;
use App\Http\Middleware\AuthoringEnabled;
use Illuminate\Support\Facades\Route;
use WebNubs\Laravel\Delivery\Http\Middleware\PlayerPolicyHeader;

// The learner pages carry the package's policy, which follows GROUT_ISOLATION: the nonce its
// import map needs, and `blob:` for the viewer's verified widget imports (not in frame mode).
Route::middleware(PlayerPolicyHeader::class)->group(function () {
    Route::get('/', [ContentController::class, 'index'])->name('content.index');
    Route::get('/content/{content}', [ContentController::class, 'show'])->name('content.show');
    Route::get('/operator/content/{content}', [OperatorController::class, 'show'])->name('operator.content');
});

// Two placements on one page, for the browser tests (tests/js/two-placements.browser.mjs): the
// learner page's player component given two content ids. Local only, behind the authoring guard.
Route::middleware([PlayerPolicyHeader::class, AuthoringEnabled::class])->group(function () {
    Route::get('/content/{content}/with/{other}', [ContentController::class, 'pair'])->name('content.pair');
});

// Every authoring page runs the viewer in the page (the preview, each widget's publish check)
// whatever the learners' isolation is, so it takes the inline policy. Off unless authoring is
// enabled (D-10); there is no authentication.
Route::middleware([PlayerPolicyHeader::class.':inline', AuthoringEnabled::class])->group(function () {
    Route::get('/author', [CompositionController::class, 'index'])->name('author.index');
    // The Widgets page: the host's theme per installed widget (WidgetThemeController).
    Route::get('/author/widgets', [WidgetThemeController::class, 'index'])->name('author.widgets');
    Route::get('/author/content/{content}', [CompositionController::class, 'show'])->name('author.compose');
    Route::get('/author/content/{content}/containers/{widget}', [CompositionController::class, 'container'])
        ->where('widget', '.+')
        ->name('author.container');
    // The author page (D-05).
    Route::get('/author/content/{content}/widgets/{widget}', [AuthorController::class, 'show'])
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

// The learner endpoints (state, events, incidents, token refresh and the frame document) are
// webnubs/laravel's own routes under /grout, registered by config/webnubs.php `delivery`.
