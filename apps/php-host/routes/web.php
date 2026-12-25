<?php

use App\Http\Controllers\ContentController;
use App\Http\Controllers\Grout\AuthorController;
use App\Http\Controllers\Grout\CompositionController;
use App\Http\Controllers\Grout\WidgetTypeController;
use App\Http\Controllers\Grout\OperatorController;
use App\Http\Controllers\Grout\WidgetThemeController;
use App\Http\Controllers\PlaceholderImageController;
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

// A test image this host draws itself (PlaceholderImageController): what the author page's
// "Choose an asset" offers. Public, because learners load it too, and outside the web group:
// the response is marked public and kept for a year, so it must carry no session cookie.
Route::get('/placeholder/{width}x{height}', PlaceholderImageController::class)
    ->where(['width' => '[0-9]{1,4}', 'height' => '[0-9]{1,4}'])
    ->withoutMiddleware('web')
    ->name('placeholder');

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
    // The author page: one editor on the whole content instance (nested containers, part 2).
    Route::get('/author/content/{content}', [AuthorController::class, 'show'])->name('author.compose');
});

// The author page's save (the whole document), the editor's widget types, and create, publish and
// discard. JSON, not pages, so outside the
// CSP group; in the web group for the session and CSRF. Off unless enabled (D-10). The authoring
// files are webnubs/laravel's route under /author/files, registered by config/webnubs.php `authoring`.
Route::middleware(AuthoringEnabled::class)->group(function () {
    Route::middleware('throttle:grout')->group(function () {
        Route::put('/author/content/{content}', [AuthorController::class, 'save'])->name('author.content.save');
        Route::get('/author/widget-type', WidgetTypeController::class)->name('author.widget-type');
        Route::post('/author/content', [CompositionController::class, 'store'])->name('author.content.store');
        Route::post('/author/content/{content}/publish', [CompositionController::class, 'publish'])->name('author.compose.publish');
        Route::post('/author/content/{content}/discard', [CompositionController::class, 'discard'])->name('author.compose.discard');
        Route::put('/author/widgets/theme', [WidgetThemeController::class, 'update'])->name('author.widgets.theme');
    });
});

// The learner endpoints (state, events, incidents, token refresh and the frame document) are
// webnubs/laravel's own routes under /grout, registered by config/webnubs.php `delivery`.
