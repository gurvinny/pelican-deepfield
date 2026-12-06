<?php

declare(strict_types=1);

namespace Gurvinny\Deepfield\Tests;

use Gurvinny\Deepfield\DeepfieldPlugin;
use Gurvinny\Deepfield\Providers\DeepfieldPluginProvider;
use PHPUnit\Framework\Attributes\DataProvider;

final class SettingsTest extends TestCase
{
    /** @return iterable<string, array{string, mixed, mixed}> */
    public static function coercions(): iterable
    {
        yield 'bool true string'   => ['crt_bloom', 'true', true];
        yield 'bool on'            => ['crt_bloom', 'on', true];
        yield 'bool yes'           => ['audio_cues', 'yes', true];
        yield 'bool 0'             => ['crt_bloom', '0', false];
        yield 'bool native false'  => ['crt_bloom', false, false];
        yield 'bool junk default'  => ['audio_cues', 'maybe', false];
        yield 'bool junk default on' => ['crt_bloom', 'maybe', true];
        yield 'bool empty default' => ['crt_bloom', '', true];
        yield 'enum allowed'       => ['terminal_palette', 'nord_aurora', 'nord_aurora'];
        yield 'enum rejected'      => ['terminal_palette', '"><script>', 'cosmic'];
        yield 'enum case exact'    => ['theme_mode', 'Light', 'dark'];
        yield 'enum not a string'  => ['theme_mode', true, 'dark'];
        yield 'null default'       => ['star_density', null, 'medium'];
        yield 'nebula off default' => ['nebula_enabled', null, false];
    }

    #[DataProvider('coercions')]
    public function test_coerce(string $key, mixed $raw, mixed $expected): void
    {
        $this->assertSame($expected, DeepfieldPlugin::coerce($key, $raw));
    }

    public function test_unknown_key_is_rejected(): void
    {
        $this->assertNull(DeepfieldPlugin::coerce('not_a_setting', 'x'));
    }

    public function test_every_setting_has_a_valid_default(): void
    {
        foreach (DeepfieldPlugin::SETTINGS as $key => $spec) {
            $this->assertSame($spec['default'], DeepfieldPlugin::coerce($key, null), $key);
            $this->assertStringStartsWith('DEEPFIELD_', $spec['env'], $key);
            if ($spec['type'] === 'enum') {
                $this->assertContains($spec['default'], $spec['values'], $key);
            }
        }
    }

    public function test_config_file_matches_declared_defaults(): void
    {
        $config = require DF_ROOT.'/config/deepfield.php';
        foreach (DeepfieldPlugin::SETTINGS as $key => $spec) {
            $this->assertArrayHasKey($key, $config);
            $this->assertSame($spec['default'], $config[$key], $key);
        }
    }

    public function test_settings_are_read_from_the_env_file(): void
    {
        $app = $this->boot("APP_INSTALLED=true\nFILAMENT_DEFAULT_THEME=none\nDEEPFIELD_STAR_DENSITY=high\nDEEPFIELD_CRT_BLOOM=false\n");
        $app->register(DeepfieldPluginProvider::class);

        $this->assertSame('high', config('deepfield.star_density'));
        $this->assertFalse(config('deepfield.crt_bloom'));
        $this->assertSame('cosmic', config('deepfield.terminal_palette'));
    }

    public function test_process_environment_does_not_override_the_file(): void
    {
        putenv('DEEPFIELD_STAR_DENSITY=low');
        $_ENV['DEEPFIELD_STAR_DENSITY'] = $_SERVER['DEEPFIELD_STAR_DENSITY'] = 'low';
        try {
            $app = $this->boot("APP_INSTALLED=true\nFILAMENT_DEFAULT_THEME=none\nDEEPFIELD_STAR_DENSITY=high\n");
            $app->register(DeepfieldPluginProvider::class);
            $this->assertSame('high', config('deepfield.star_density'));
        } finally {
            putenv('DEEPFIELD_STAR_DENSITY');
            unset($_ENV['DEEPFIELD_STAR_DENSITY'], $_SERVER['DEEPFIELD_STAR_DENSITY']);
        }
    }

    public function test_env_file_read_keeps_only_deepfield_keys(): void
    {
        $app = $this->boot("APP_KEY=base64:secret\nDB_PASSWORD=hunter2\nFILAMENT_DEFAULT_THEME=none\nDEEPFIELD_STAR_DENSITY=high\n");

        $read = (new DeepfieldPluginProvider($app))->readEnvFile();

        $this->assertSame(['FILAMENT_DEFAULT_THEME' => 'none', 'DEEPFIELD_STAR_DENSITY' => 'high'], $read);
    }

    public function test_save_writes_every_key_and_keeps_hidden_fields(): void
    {
        $app = $this->boot("APP_INSTALLED=true\nFILAMENT_DEFAULT_THEME=none\nDEEPFIELD_NEBULA_HUE=rose\n");
        $app->register(DeepfieldPluginProvider::class);

        // nebula_hue is hidden while the haze is off, so the form omits it.
        (new DeepfieldPlugin())->saveSettings(['star_density' => 'low', 'terminal_palette' => 'evil', 'audio_cues' => true]);

        $env = file_get_contents($this->envFile());
        $this->assertStringContainsString('DEEPFIELD_STAR_DENSITY=low', $env);
        $this->assertStringContainsString('DEEPFIELD_TERMINAL_PALETTE=cosmic', $env);
        $this->assertStringContainsString('DEEPFIELD_AUDIO_CUES=true', $env);
        $this->assertStringContainsString('DEEPFIELD_NEBULA_HUE=rose', $env);
        foreach (DeepfieldPlugin::SETTINGS as $spec) {
            $this->assertStringContainsString($spec['env'].'=', $env);
        }
    }
}
