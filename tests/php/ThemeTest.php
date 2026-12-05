<?php

declare(strict_types=1);

namespace Gurvinny\Deepfield\Tests;

use App\Contracts\Plugins\HasPluginSettings;
use App\Contracts\Plugins\HasTheme;
use App\Models\Plugin;
use Filament\View\PanelsRenderHook;
use Gurvinny\Deepfield\DeepfieldPlugin;
use PHPUnit\Framework\Attributes\DataProvider;

final class ThemeTest extends TestCase
{
    private function manifest(): array
    {
        return json_decode((string) file_get_contents(DF_ROOT.'/plugin.json'), true, flags: JSON_THROW_ON_ERROR);
    }

    public function test_implements_the_panel_contracts(): void
    {
        $plugin = new DeepfieldPlugin();
        $this->assertInstanceOf(HasTheme::class, $plugin);
        $this->assertInstanceOf(HasPluginSettings::class, $plugin);
        $this->assertSame($this->manifest()['id'], $plugin->getId());
        $this->assertSame('theme', $this->manifest()['category']);
    }

    public function test_vite_entries_exist_where_the_panel_build_globs(): void
    {
        foreach ((new DeepfieldPlugin())->getThemeViteEntry() as $entry) {
            $this->assertMatchesRegularExpression('#^plugins/deepfield/resources/(css|js)/[^/]+\.(css|js)$#', $entry);
            $this->assertFileExists(DF_ROOT.'/'.substr($entry, strlen('plugins/deepfield/')));
        }
    }

    public function test_fonts_are_self_hosted(): void
    {
        $this->assertNull((new DeepfieldPlugin())->getThemeFont());
        $css = (string) file_get_contents(DF_ROOT.'/resources/css/deepfield.css');
        preg_match_all("#url\\('([^']+\\.woff2)'\\)#", $css, $m);
        $this->assertCount(3, $m[1]);
        foreach ($m[1] as $rel) {
            $this->assertFileExists(DF_ROOT.'/resources/css/'.$rel);
        }
    }

    public function test_render_hooks_are_head_and_body(): void
    {
        $hooks = (new DeepfieldPlugin())->getThemeRenderHooks();
        $this->assertSame([PanelsRenderHook::HEAD_END, PanelsRenderHook::BODY_START, PanelsRenderHook::PAGE_HEADER_WIDGETS_BEFORE], array_keys($hooks));
    }

    public function test_palette_has_every_role_and_shade(): void
    {
        $palette = DeepfieldPlugin::palette();
        $this->assertSame(['gray', 'primary', 'success', 'warning', 'danger', 'info'], array_keys($palette));
        foreach ($palette as $role => $shades) {
            $this->assertSame([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950], array_keys($shades), $role);
        }
    }

    public function test_colours_follow_the_setting(): void
    {
        $this->boot();
        config(['deepfield.panel_colors' => true]);
        $this->assertSame(DeepfieldPlugin::palette(), (new DeepfieldPlugin())->getThemeColors());
        config(['deepfield.panel_colors' => false]);
        $this->assertSame([], (new DeepfieldPlugin())->getThemeColors());
    }

    public function test_head_escapes_and_allowlists(): void
    {
        $this->boot();
        config(['deepfield.terminal_palette' => '"><script>alert(1)</script>', 'deepfield.star_density' => 'high']);
        $head = (new DeepfieldPlugin())->renderHead();

        $this->assertStringNotContainsString('<script', $head);
        $this->assertSame(1, preg_match('/<meta name="df-settings" content="([^"]*)">/', $head, $m));
        $settings = json_decode(html_entity_decode($m[1], ENT_QUOTES), true);
        $this->assertSame('cosmic', $settings['terminal_palette']);
        $this->assertSame('high', $settings['star_density']);
        $this->assertStringNotContainsString('%2523', $head);
    }

    public function test_body_reflects_console_and_colour_settings(): void
    {
        $this->boot();
        config(['deepfield.console_always_dark' => false, 'deepfield.panel_colors' => false, 'deepfield.scanline_density' => 'heavy']);
        $body = (new DeepfieldPlugin())->renderBody();

        $this->assertStringContainsString('<canvas id="df-nebula" aria-hidden="true">', $body);
        $this->assertStringContainsString('<canvas id="df-starfield" aria-hidden="true">', $body);
        $this->assertStringContainsString('setAttribute("data-df-console","auto")', $body);
        $this->assertStringContainsString('setAttribute("data-df-colors","0")', $body);
        $this->assertStringContainsString('setAttribute("data-df-scan","heavy")', $body);
    }

    /** @return iterable<string, array{string, bool}> */
    public static function panels(): iterable
    {
        yield 'beta38' => ['1.0.0-beta38', false];
        yield 'rc.2'   => ['1.0.0-rc.2', false];
        yield 'rc.3'   => ['1.0.0-rc.3', true];
        yield 'rc.4'   => ['1.0.0-rc.4', true];
        yield '1.0.0'  => ['1.0.0', true];
        yield '1.4.2'  => ['1.4.2', true];
        yield '2.0.0'  => ['2.0.0', false];
    }

    #[DataProvider('panels')]
    public function test_panel_version_floor(string $panel, bool $compatible): void
    {
        $this->boot();
        $model = new Plugin();
        $model->panel_version = $this->manifest()['panel_version'];
        $this->assertSame($compatible, $model->isCompatible($panel));
    }

    public function test_manifest_versions_and_api(): void
    {
        $this->boot();
        $manifest = $this->manifest();
        $update = json_decode((string) file_get_contents(DF_ROOT.'/update.json'), true, flags: JSON_THROW_ON_ERROR);

        $this->assertSame($manifest['version'], $update['*']['version']);
        $this->assertStringEndsWith('/v'.$manifest['version'].'/deepfield.zip', $update['*']['download_url']);
        $this->assertLessThanOrEqual(Plugin::SUPPORTED_API_VERSION, $manifest['api_version']);
        $this->assertSame('Gurvinny\\Deepfield', $manifest['namespace']);
        $this->assertSame('DeepfieldPlugin', $manifest['class']);
    }

    public function test_fleet_frame_renders_only_on_the_server_list(): void
    {
        $plugin = new DeepfieldPlugin();
        $this->assertSame('', $plugin->renderFleet([]));
        $this->assertSame('', $plugin->renderFleet(['App\\Filament\\Admin\\Pages\\Dashboard']));
        $html = $plugin->renderFleet([DeepfieldPlugin::SERVER_LIST_PAGE]);
        $this->assertStringContainsString('id="df-fleet"', $html);
        $this->assertStringContainsString('wire:ignore', $html);
        foreach (['total', 'online', 'busy', 'offline'] as $key) {
            $this->assertStringContainsString('data-df-n="'.$key.'"', $html);
        }
    }

    public function test_telemetry_frame_renders_only_on_the_console(): void
    {
        $plugin = new DeepfieldPlugin();
        $this->assertSame('', $plugin->renderTelemetry([]));
        $this->assertSame('', $plugin->renderTelemetry([DeepfieldPlugin::SERVER_LIST_PAGE]));
        $html = $plugin->renderTelemetry([DeepfieldPlugin::CONSOLE_PAGE]);
        $this->assertStringContainsString('id="df-telemetry"', $html);
        $this->assertStringContainsString('wire:ignore', $html);
        $this->assertStringContainsString('aria-hidden="true"', $html);
        $this->assertSame('', $plugin->renderFleet([DeepfieldPlugin::CONSOLE_PAGE]));
    }
}
