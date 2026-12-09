<?php

use App\Models\GroutAccessToken;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// A bearer token is minted per content-page view; expired ones are pruned daily.
Schedule::command('model:prune', ['--model' => [GroutAccessToken::class]])->daily();
