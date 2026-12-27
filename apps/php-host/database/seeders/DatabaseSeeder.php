<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $this->call(DemoContentSeeder::class);
        $this->call(TrueFalseDemoSeeder::class);
        $this->call(TrueFalseSolidDemoSeeder::class);
        $this->call(MixedFrameworksDemoSeeder::class);
        $this->call(VideoDemoSeeder::class);
        $this->call(NestedDemoSeeder::class);
        $this->call(FillBlanksDemoSeeder::class);
        $this->call(MatchingDemoSeeder::class);
        $this->call(ImageHotspotsDemoSeeder::class);
        $this->call(AudioDemoSeeder::class);
        $this->call(VideoFileDemoSeeder::class);
    }
}
