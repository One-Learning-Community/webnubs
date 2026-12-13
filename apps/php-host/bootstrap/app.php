<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\View\ViewException;
use WebNubs\Laravel\Delivery\Page\ConfigVersionMismatch;
use WebNubs\Laravel\Delivery\Page\ModuleNotInstalled;
use WebNubs\Laravel\Delivery\Page\PlayerNotInstalled;
use WebNubs\Laravel\Delivery\Page\RuntimeNotInstalled;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        //
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // No runtime or no player installed: no page can map the viewer. The message names the
        // command and no filesystem path. Thrown from inside a Blade component, so it arrives
        // wrapped in a ViewException.
        $notInstalled = fn (Throwable $e) => response($e->getMessage(), 503, ['Content-Type' => 'text/plain; charset=utf-8']);
        $exceptions->render(fn (RuntimeNotInstalled|PlayerNotInstalled $e) => $notInstalled($e));
        // The author page resolves content the way the learner page does, and refuses it the same
        // way: a module that is not installed (or has no served path), or an entry at another
        // configVersion (MIGRATE-035), is a 503 saying why. The learner page itself refuses one
        // placement in its own status line instead.
        $exceptions->render(fn (ModuleNotInstalled|ConfigVersionMismatch $e) => $notInstalled($e));
        $exceptions->render(function (ViewException $e) use ($notInstalled) {
            $cause = $e->getPrevious();

            return $cause instanceof RuntimeNotInstalled || $cause instanceof PlayerNotInstalled ? $notInstalled($cause) : null;
        });
    })->create();
