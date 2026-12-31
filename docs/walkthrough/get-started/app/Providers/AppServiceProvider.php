<?php

namespace App\Providers;

use App\Grout\LessonContent;
use Illuminate\Support\ServiceProvider;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Learner\SessionLearnerResolver;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(ContentResolver::class, LessonContent::class);
        $this->app->bind(LearnerResolver::class, SessionLearnerResolver::class);
    }

    public function boot(): void
    {
        //
    }
}
