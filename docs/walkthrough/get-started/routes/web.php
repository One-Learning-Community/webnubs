<?php

use Illuminate\Support\Facades\Route;
use WebNubs\Laravel\Delivery\Http\Middleware\PlayerPolicyHeader;

Route::get('/', function () {
    return view('welcome');
});

Route::view('/lesson', 'lesson')->middleware(PlayerPolicyHeader::class);
