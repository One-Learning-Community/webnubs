<?php

namespace Tests\Delivery\Page;

use Tests\Delivery\Prebuilt\BuildsSets;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Content\PublishedContent;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSet;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/** An active runtime and player, installed modules, and a resolver over envelopes written as JSON. */
trait PreparesPages
{
    use BuildsSets;

    protected const ASSETS = 'https://app.test/grout';

    protected function preparePages(bool $runtime = true, bool $player = true): void
    {
        $this->setUpSets();
        config(['webnubs.delivery.assets_url' => self::ASSETS]);
        if ($runtime) {
            app(PrebuiltSet::class)->installFolder(SetKind::Runtime, $this->runtimeSet());
        }
        if ($player) {
            app(PrebuiltSet::class)->installFolder(SetKind::Player, $this->playerSet());
        }
    }

    /**
     * @param  string|null  $bytes  the module's bytes, so two calls with different bytes are two versions of one module
     */
    protected function installModule(string $path, ?int $configVersion = 1, ?string $servedPath = null, ?string $bytes = null, bool $current = true): InstalledModule
    {
        $sha256 = hash('sha256', $bytes ?? "bytes of {$path}");

        return InstalledModule::create([
            'path' => $path,
            'name' => 'test-'.basename($path, '.js'),
            'disk' => 'wn',
            'externals' => [],
            'served_path' => $servedPath ?? Installer::servedPath($path, $sha256),
            'integrity' => 'sha256-'.base64_encode(hex2bin($sha256)),
            'title' => 'Title of '.$path,
            'config_version' => $configVersion,
            'is_current' => $current,
        ]);
    }

    /** @param array<string, string> $envelopes content id => envelope JSON
     * @param array<string, string> $titles content id => the host's display title */
    protected function resolveEnvelopes(array $envelopes, array $titles = []): void
    {
        $this->app->instance(ContentResolver::class, new class($envelopes, $titles) implements ContentResolver
        {
            public function __construct(private array $envelopes, private array $titles = []) {}

            public function find(string $contentId): ?PublishedContent
            {
                return isset($this->envelopes[$contentId])
                    ? new PublishedContent($contentId, json_decode($this->envelopes[$contentId], false, flags: JSON_THROW_ON_ERROR), $this->titles[$contentId] ?? null)
                    : null;
            }
        });
    }

    protected static function envelope(string $widgets, int $schemaVersion = 1): string
    {
        return '{"schemaVersion":'.$schemaVersion.',"widgets":'.$widgets.'}';
    }

    /** An entry whose `module` is the stored {url, integrity} shape. */
    protected static function pinnedEntry(InstalledModule $module, string $widgetId = 'w', mixed $configVersion = 1, ?string $url = null, ?string $integrity = null): string
    {
        $reference = ['url' => $url ?? self::ASSETS.'/'.$module->served_path, 'integrity' => $integrity ?? $module->integrity->toSri()];

        return '{"widgetId":'.json_encode($widgetId).',"module":'.json_encode($reference, JSON_UNESCAPED_SLASHES).',"configVersion":'.json_encode($configVersion).',"config":{}}';
    }

    protected static function entry(string $widgetId = 'w', string $module = 'widgets/mcq.js', mixed $configVersion = 1, string $config = '{}'): string
    {
        return '{"widgetId":'.json_encode($widgetId).',"module":'.json_encode($module).',"configVersion":'.json_encode($configVersion).',"config":'.$config.'}';
    }
}
