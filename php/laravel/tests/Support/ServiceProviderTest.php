<?php

namespace Tests\Support;

use Illuminate\Config\Repository;
use Illuminate\Container\Container;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Validation\Envelope\EnvelopeCheck;
use WebNubs\Laravel\Validation\FormSchema\FormSchemaCheck;
use WebNubs\Laravel\Validation\NeedsAttention;
use WebNubs\Laravel\Validation\Settings\SettingsCheck;
use WebNubs\Laravel\WebNubsServiceProvider;

final class ServiceProviderTest extends TestCase
{
    public function test_each_check_is_bound_once(): void
    {
        $app = new Container;
        $app->instance('config', new Repository);
        (new WebNubsServiceProvider($app))->register();

        foreach ([SettingsCheck::class, EnvelopeCheck::class, FormSchemaCheck::class, NeedsAttention::class] as $class) {
            $this->assertTrue($app->bound($class), $class);
            $this->assertSame($app->make($class), $app->make($class), $class);
        }
    }
}
