<?php

namespace Gurvinny\Deepfield\Providers;

use App\Services\Helpers\ThemeService;
use App\Traits\EnvironmentWriterTrait;
use Dotenv\Dotenv;
use Filament\Facades\Filament;
use Filament\Support\Facades\FilamentView;
use Filament\View\PanelsRenderHook;
use Gurvinny\Deepfield\DeepfieldPlugin;
use Illuminate\Foundation\Vite;
use Illuminate\Support\ServiceProvider;
use Throwable;

class DeepfieldPluginProvider extends ServiceProvider
{
    use EnvironmentWriterTrait;

    /** Written once, so the upgrade step below never runs a second time. */
    public const MIGRATED_KEY = 'DEEPFIELD_V2_DEFAULTED';

    /** @var array<string, string> DEEPFIELD_* keys from .env, plus the theme keys the upgrade step needs. */
    protected array $env = [];

    /** False when .env could not be read or parsed: the upgrade step then never writes. */
    protected bool $envRead = false;

    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../../config/deepfield.php', 'deepfield');

        $this->env = $this->readEnvFile();

        $this->app['config']->set('deepfield', $this->readSettings($this->env));
    }

    public function boot(): void
    {
        $this->loadTranslationsFrom(__DIR__.'/../../lang', 'deepfield');

        $this->publishes([
            __DIR__.'/../../config/deepfield.php' => config_path('deepfield.php'),
        ], 'deepfield-config');

        $this->defaultOnUpgrade();
        $this->themeErrorPages();
    }

    /**
     * Resolve settings from the panel's .env file rather than through env().
     *
     * env() reads the process environment, and Laravel's Dotenv repository is
     * immutable: it will not overwrite a variable that is already set. The PHP-FPM
     * pool ships with clear_env = no, so workers inherit the master environment.
     * Together that means any DEEPFIELD_* exported into the environment silently
     * wins over the .env file forever, and settings saved through the panel appear
     * to revert the next time the form is opened.
     *
     * @param  array<string, string>  $stored
     * @return array<string, mixed>
     */
    public function readSettings(array $stored): array
    {
        $settings = [];

        foreach (DeepfieldPlugin::SETTINGS as $key => $spec) {
            $settings[$key] = DeepfieldPlugin::coerce($key, $stored[$spec['env']] ?? null);
        }

        return $settings;
    }

    /**
     * Keep Deepfield on for panels upgrading from 1.x.
     *
     * Since rc.3 a theme only renders when it is the active one, and the panel's
     * default is "none". Deepfield 1.x was always on, so without this step every
     * existing install would lose the theme on update with no explanation.
     *
     * Runs at most once, and only when FILAMENT_DEFAULT_THEME has never been
     * written: an admin who picked "none" or another theme has that key in .env,
     * and that choice is left alone.
     */
    public function defaultOnUpgrade(): void
    {
        if (! $this->envRead || ! class_exists(ThemeService::class) || ! config('app.installed', true)) {
            return;
        }

        if (array_key_exists(self::MIGRATED_KEY, $this->env) || array_key_exists('FILAMENT_DEFAULT_THEME', $this->env)) {
            return;
        }

        try {
            $this->writeToEnvironment([
                'FILAMENT_DEFAULT_THEME' => 'deepfield',
                self::MIGRATED_KEY => 'true',
            ]);
            config(['panel.filament.default-theme' => 'deepfield']);
        } catch (Throwable) {
            // An unwritable .env leaves the theme off, exactly as the panel
            // would; the admin can still set it as the default from Plugins.
        }
    }

    /**
     * Error pages (404, 500, ...) render the simple layout outside any panel, so
     * the panel-scoped theme hooks never fire there and the page falls back to
     * stock Filament. These global hooks fill in only when no panel is serving.
     */
    public function themeErrorPages(): void
    {
        $outsidePanel = static fn (): bool => Filament::getCurrentPanel() === null && self::isActiveTheme() && DeepfieldPlugin::assetsBuilt();

        FilamentView::registerRenderHook(PanelsRenderHook::STYLES_AFTER, function () use ($outsidePanel): string {
            if (! $outsidePanel()) {
                return '';
            }

            try {
                return app(Vite::class)(app(DeepfieldPlugin::class)->getThemeViteEntry())->toHtml();
            } catch (Throwable) {
                return '';
            }
        });

        FilamentView::registerRenderHook(PanelsRenderHook::HEAD_END, fn (): string => $outsidePanel() ? app(DeepfieldPlugin::class)->renderHead() : '');
        FilamentView::registerRenderHook(PanelsRenderHook::BODY_START, fn (): string => $outsidePanel() ? app(DeepfieldPlugin::class)->renderBody() : '');
    }

    protected static function isActiveTheme(): bool
    {
        try {
            return app(ThemeService::class)->isActive('deepfield');
        } catch (Throwable) {
            return false;
        }
    }

    /**
     * Read DEEPFIELD_* keys, and the two theme keys, out of the panel's .env file.
     *
     * Nothing is written back to the process environment. Any failure to read or
     * parse yields an empty set, which leaves every setting on its documented
     * default rather than surfacing an error in the panel.
     *
     * @return array<string, string>
     */
    public function readEnvFile(): array
    {
        $path = $this->app->environmentFilePath();

        if (! is_file($path) || ! is_readable($path)) {
            return [];
        }

        try {
            $parsed = Dotenv::parse((string) file_get_contents($path));
        } catch (Throwable) {
            return [];
        }

        $this->envRead = true;
        $kept = [];

        foreach ($parsed as $key => $value) {
            if ((str_starts_with($key, 'DEEPFIELD_') || $key === 'FILAMENT_DEFAULT_THEME') && is_string($value)) {
                $kept[$key] = $value;
            }
        }

        return $kept;
    }
}
