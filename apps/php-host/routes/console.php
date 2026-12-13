<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use WebNubs\Laravel\Delivery\Access\AccessTokens;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// A bearer token is minted per content-page view; expired ones are pruned daily.
Schedule::call(fn () => app(AccessTokens::class)->prune())->name('webnubs:prune-access-tokens')->daily();
