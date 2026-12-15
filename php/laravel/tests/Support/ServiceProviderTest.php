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

    public function test_a_host_config_published_before_a_key_existed_still_gets_the_default(): void
    {
        $app = new Container;
        $app->instance('config', new Repository([
            'webnubs' => ['registry' => ['module_disk' => 's3', 'module_prefix' => 'cdn']],
        ]));
        (new WebNubsServiceProvider($app))->register();

        $registry = $app['config']->get('webnubs.registry');
        $this->assertSame('s3', $registry['module_disk'], 'the host\'s own value wins');
        $this->assertSame('cdn', $registry['module_prefix']);
        $this->assertSame('widgets', $registry['widgets_dir'], 'a key the host never published has its default');
        $this->assertSame(10 * 1024 * 1024, $registry['max_archive_bytes']);
    }

    public function test_a_host_config_published_before_sources_existed_still_gets_them(): void
    {
        $app = new Container;
        $app->instance('config', new Repository([
            'webnubs' => ['registry' => ['module_disk' => 's3']],
        ]));
        (new WebNubsServiceProvider($app))->register();

        $config = $app['config'];
        $this->assertSame('https://registry.npmjs.org', $config->get('webnubs.sources.default.url'));
        $this->assertNull($config->get('webnubs.sources.default.token'));
        $this->assertSame([], $config->get('webnubs.sources.default.tarball_hosts'));
        $this->assertSame([], $config->get('webnubs.sources.scopes'));
        $this->assertSame(5 * 1024 * 1024, $config->get('webnubs.registry.max_metadata_bytes'));
        $this->assertSame(30, $config->get('webnubs.registry.http_timeout'));
        $this->assertSame(5, $config->get('webnubs.registry.http_connect_timeout'));
    }

    public function test_a_hosts_own_sources_win_and_the_rest_is_filled_in(): void
    {
        $app = new Container;
        $app->instance('config', new Repository([
            'webnubs' => ['sources' => [
                'default' => ['url' => 'https://mirror.example'],
                'scopes' => ['@acme' => ['url' => 'https://npm.acme.test', 'token' => 't']],
            ]],
        ]));
        (new WebNubsServiceProvider($app))->register();

        $config = $app['config'];
        $this->assertSame('https://mirror.example', $config->get('webnubs.sources.default.url'));
        $this->assertNull($config->get('webnubs.sources.default.token'), 'a key the host never gave has its default');
        $this->assertSame([], $config->get('webnubs.sources.default.tarball_hosts'));
        $this->assertSame('t', $config->get('webnubs.sources.scopes')['@acme']['token']);
    }
}
