<?php

declare(strict_types=1);

namespace Gurvinny\Deepfield\Tests;

use Gurvinny\Deepfield\Providers\DeepfieldPluginProvider;

final class UpgradeTest extends TestCase
{
    private function bootWith(string $env): string
    {
        $app = $this->boot($env);
        $app->register(DeepfieldPluginProvider::class);

        return (string) file_get_contents($this->envFile());
    }

    public function test_sets_deepfield_default_once_on_a_1x_install(): void
    {
        $after = $this->bootWith("APP_INSTALLED=true\nDEEPFIELD_STAR_DENSITY=low\n");

        $this->assertStringContainsString('FILAMENT_DEFAULT_THEME=deepfield', $after);
        $this->assertStringContainsString(DeepfieldPluginProvider::MIGRATED_KEY.'=true', $after);
        $this->assertStringContainsString('DEEPFIELD_STAR_DENSITY=low', $after);
        $this->assertSame('deepfield', config('panel.filament.default-theme'));
    }

    public function test_runs_only_once(): void
    {
        $first = $this->bootWith("APP_INSTALLED=true\n");
        // Admin later picks no theme; the marker must stop a second rewrite.
        $edited = str_replace('FILAMENT_DEFAULT_THEME=deepfield', 'FILAMENT_DEFAULT_THEME=nord-theme', $first);
        file_put_contents($this->envFile(), $edited);
        $app = $this->app;
        $app->register(new DeepfieldPluginProvider($app), force: true);

        $this->assertSame($edited, file_get_contents($this->envFile()));
    }

    public function test_respects_an_explicit_admin_choice(): void
    {
        $env = "APP_INSTALLED=true\nFILAMENT_DEFAULT_THEME=none\n";
        $this->assertSame($env, $this->bootWith($env));
    }

    public function test_respects_the_marker_even_without_a_default(): void
    {
        $env = "APP_INSTALLED=true\n".DeepfieldPluginProvider::MIGRATED_KEY."=true\n";
        $this->assertSame($env, $this->bootWith($env));
    }

    public function test_skips_a_panel_that_is_not_installed(): void
    {
        $env = "APP_INSTALLED=false\n";
        $this->assertSame($env, $this->bootWith($env));
    }

    public function test_never_writes_an_env_it_could_not_parse(): void
    {
        // Laravel will not boot on a broken .env at all, so corrupt it after
        // boot: the case where only Deepfield's own read fails.
        $app = $this->boot("APP_INSTALLED=true\n");
        $broken = "APP_INSTALLED=true\nBROKEN=\"unterminated\n";
        file_put_contents($this->envFile(), $broken);
        $app->register(DeepfieldPluginProvider::class);

        $this->assertSame($broken, file_get_contents($this->envFile()));
        $this->assertSame('medium', config('deepfield.star_density'));
    }
}
