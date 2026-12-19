<?php

use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;
use WebNubs\Laravel\Delivery\Http\Controllers\EventController;
use WebNubs\Laravel\Delivery\Http\Controllers\FrameController;
use WebNubs\Laravel\Delivery\Http\Controllers\HostRecordController;
use WebNubs\Laravel\Delivery\Http\Controllers\IncidentController;
use WebNubs\Laravel\Delivery\Http\Controllers\ResultController;
use WebNubs\Laravel\Delivery\Http\Controllers\StateController;
use WebNubs\Laravel\Delivery\Http\Controllers\TokenController;
use WebNubs\Laravel\Delivery\Http\Middleware\Bearer;
use WebNubs\Laravel\Delivery\Http\Middleware\FramePolicyHeader;

/*
 * The learner endpoints, registered when `webnubs.delivery.routes` is true. Rate limiting is the
 * host's: add a throttle to `bearer_middleware` and `refresh_middleware`.
 */
$delivery = (array) config('webnubs.delivery');
$prefix = trim((string) $delivery['prefix'], '/');

Route::prefix($prefix)->name($prefix.'.')->group(function () use ($delivery) {
    // The adapter's endpoints. BEARER ONLY: no session and no CSRF, because nothing ambient
    // authenticates them; Bearer scopes each request to one learner and one content id.
    // `{widget}` admits slashes: ENVELOPE-007 bounds no widgetId characters.
    Route::middleware([...(array) $delivery['bearer_middleware'], Bearer::class])
        ->withoutMiddleware([StartSession::class, ShareErrorsFromSession::class, PreventRequestForgery::class])
        ->group(function () {
            Route::get('state/{content}/{widget}', [StateController::class, 'show'])
                ->where('widget', '.+')
                ->name('state.show');
            Route::put('state/{content}/{widget}', [StateController::class, 'update'])
                ->where('widget', '.+')
                ->name('state.update');
            // The viewer's own record of what it observed, and the result it reported per entry.
            Route::get('host-record/{content}', [HostRecordController::class, 'show'])->name('host-record.show');
            Route::put('host-record/{content}', [HostRecordController::class, 'update'])->name('host-record.update');
            Route::put('result/{content}', [ResultController::class, 'update'])->name('result.update');
            Route::post('events', [EventController::class, 'store'])->name('events.store');
            Route::post('incidents', [IncidentController::class, 'store'])->name('incidents.store');
        });

    // A fresh bearer token for the session's learner: session + CSRF, like any same-origin write.
    Route::post('tokens', [TokenController::class, 'store'])
        ->middleware((array) $delivery['refresh_middleware'])
        ->name('tokens.store');

    // The frame document, in isolation `frame`: its own sandboxing policy, never the host layout.
    // The controller answers 404 in inline isolation.
    Route::get('frame/{content}', [FrameController::class, 'show'])
        ->middleware([...(array) $delivery['frame_middleware'], FramePolicyHeader::class])
        ->name('frame');
});
