<?php

namespace Gurvinny\Deepfield;

use App\Contracts\Plugins\HasPluginSettings;
use App\Contracts\Plugins\HasTheme;
use App\Traits\EnvironmentWriterTrait;
use Closure;
use Filament\Enums\ThemeMode;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\Toggle;
use Filament\Notifications\Notification;
use Filament\Panel;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Utilities\Get;
use Filament\View\PanelsRenderHook;

class DeepfieldPlugin implements HasPluginSettings, HasTheme
{
    use EnvironmentWriterTrait;

    /**
     * Every setting, its .env key, and the only values it may hold.
     *
     * Anything not listed here is rejected on both read and write. On write this
     * keeps arbitrary strings out of the .env file; on read it keeps them out of
     * the markup the render hooks emit.
     *
     * @var array<string, array{env: string, type: string, default: mixed, values?: string[]}>
     */
    public const SETTINGS = [
        'theme_mode' => [
            'env' => 'DEEPFIELD_THEME_MODE',
            'type' => 'enum',
            'default' => 'dark',
            'values' => ['dark', 'light', 'system'],
        ],
        'panel_colors' => [
            'env' => 'DEEPFIELD_PANEL_COLORS',
            'type' => 'bool',
            'default' => true,
        ],
        'console_always_dark' => [
            'env' => 'DEEPFIELD_CONSOLE_ALWAYS_DARK',
            'type' => 'bool',
            'default' => true,
        ],
        'star_density' => [
            'env' => 'DEEPFIELD_STAR_DENSITY',
            'type' => 'enum',
            'default' => 'medium',
            'values' => ['off', 'low', 'medium', 'high'],
        ],
        'nebula_enabled' => [
            'env' => 'DEEPFIELD_NEBULA_ENABLED',
            'type' => 'bool',
            'default' => false,
        ],
        'nebula_hue' => [
            'env' => 'DEEPFIELD_NEBULA_HUE',
            'type' => 'enum',
            'default' => 'violet',
            'values' => ['violet', 'teal', 'rose'],
        ],
        'crt_bloom' => [
            'env' => 'DEEPFIELD_CRT_BLOOM',
            'type' => 'bool',
            'default' => true,
        ],
        'reduce_motion' => [
            'env' => 'DEEPFIELD_REDUCE_MOTION',
            'type' => 'bool',
            'default' => false,
        ],
        'terminal_palette' => [
            'env' => 'DEEPFIELD_TERMINAL_PALETTE',
            'type' => 'enum',
            'default' => 'cosmic',
            'values' => ['cosmic', 'minecraft', 'solarized_aurora', 'nord_aurora'],
        ],
        'scanline_density' => [
            'env' => 'DEEPFIELD_SCANLINE_DENSITY',
            'type' => 'enum',
            'default' => 'normal',
            'values' => ['off', 'fine', 'normal', 'heavy'],
        ],
        'audio_cues' => [
            'env' => 'DEEPFIELD_AUDIO_CUES',
            'type' => 'bool',
            'default' => false,
        ],
        'tab_title_suffix' => [
            'env' => 'DEEPFIELD_TAB_TITLE_SUFFIX',
            'type' => 'bool',
            'default' => true,
        ],
    ];

    /**
     * Coerce one raw value to its declared type, falling back to the default.
     *
     * Accepts the string forms .env produces as well as the native types the
     * settings form submits.
     */
    public static function coerce(string $key, mixed $value): mixed
    {
        $spec = self::SETTINGS[$key] ?? null;

        if ($spec === null) {
            return null;
        }

        if ($value === null || $value === '') {
            return $spec['default'];
        }

        if ($spec['type'] === 'bool') {
            if (is_bool($value)) {
                return $value;
            }

            return match (strtolower((string) $value)) {
                '1', 'true', 'on', 'yes' => true,
                '0', 'false', 'off', 'no' => false,
                default => $spec['default'],
            };
        }

        return in_array($value, $spec['values'], true) ? $value : $spec['default'];
    }

    public function getId(): string
    {
        return 'deepfield';
    }

    public function register(Panel $panel): void
    {
        /*
         * Default light/dark mode for users who have not chosen one.
         *
         * Only applied when Deepfield is the panel's default theme: a user who
         * picked a different theme from the menu should get that theme's idea of
         * a default, not ours. defaultThemeMode() is a fallback, never a lock;
         * Filament keeps each user's own switcher choice.
         */
        if (config('panel.filament.default-theme') === $this->getId()) {
            $panel->defaultThemeMode(ThemeMode::tryFrom($this->settings()['theme_mode']) ?? ThemeMode::Dark);
        }
    }

    public function boot(Panel $panel): void
    {
        //
    }

    // HasTheme ------------------------------------------------------------
    //
    // The panel's ThemeService wraps every value below so it only applies while
    // Deepfield is the active theme. Nothing here needs its own gate.

    /** @return array<string, array<int|string, string|int>|string> */
    public function getThemeColors(): array
    {
        // Off hands Filament's colour roles to another plugin (Theme Customizer).
        if (! $this->settings()['panel_colors']) {
            return [];
        }

        return self::palette();
    }

    public function getThemeFont(): ?string
    {
        // Fonts are self-hosted in the stylesheet. Returning a name here would
        // make the panel fetch it from Bunny Fonts, a third-party round trip.
        return null;
    }

    /** @return array<string> */
    public function getThemeViteEntry(): array
    {
        return [
            'plugins/deepfield/resources/css/deepfield.css',
            'plugins/deepfield/resources/js/head.js',
            'plugins/deepfield/resources/js/deepfield.js',
        ];
    }

    /** @return array<string, Closure> */
    public function getThemeRenderHooks(): array
    {
        return [
            PanelsRenderHook::HEAD_END   => fn (): string => $this->renderHead(),
            PanelsRenderHook::BODY_START => fn (): string => $this->renderBody(),
            PanelsRenderHook::PAGE_HEADER_WIDGETS_BEFORE => fn (array $scopes = []): string => $this->renderFleet($scopes).$this->renderTelemetry($scopes),
        ];
    }

    /** The server list's page class, named as a string so the theme loads without it. */
    public const SERVER_LIST_PAGE = 'App\\Filament\\App\\Resources\\Servers\\Pages\\ListServers';

    /** The server console page's class. */
    public const CONSOLE_PAGE = 'App\\Filament\\Server\\Pages\\Console';

    /**
     * Live telemetry on the server console: an empty frame and canvas that
     * deepfield.js draws as ring gauges for CPU, memory and disk over a
     * streaming chart, from the stat readouts Pelican's console script keeps
     * current. The same numbers are in the readouts as text, so the canvas is
     * hidden from assistive tech.
     *
     * @param  array<int, string>  $scopes
     */
    public function renderTelemetry(array $scopes = []): string
    {
        if (! in_array(self::CONSOLE_PAGE, $scopes, true)) {
            return '';
        }

        return '<section id="df-telemetry" class="df-tele" wire:ignore>'
            .'<div class="df-tele-head"><span class="df-tele-title">Live telemetry</span>'
            .'<span class="df-tele-state" data-df-tele-state>Standby</span></div>'
            .'<canvas class="df-tele-canvas" aria-hidden="true"></canvas>'
            .'</section>';
    }

    /**
     * Fleet summary on the server list: an empty frame that deepfield.js fills
     * by counting the cards. wire:ignore keeps Livewire's morph from clearing
     * the numbers when the page re-renders.
     *
     * @param  array<int, string>  $scopes
     */
    public function renderFleet(array $scopes = []): string
    {
        if (! in_array(self::SERVER_LIST_PAGE, $scopes, true)) {
            return '';
        }

        $cell = fn (string $key, string $label): string => '<div class="df-fleet-cell" data-df-cell="'.$key.'">'
            .'<span class="df-fleet-n" data-df-n="'.$key.'">0</span>'
            .'<span class="df-fleet-label">'.e($label).'</span></div>';

        return '<div id="df-fleet" class="df-fleet" wire:ignore hidden>'
            .'<div class="df-fleet-status"><span class="df-fleet-pulse" aria-hidden="true"></span>'
            .'<span class="df-fleet-total"><span data-df-n="total">0</span> <span data-df-word="one" hidden>server</span><span data-df-word="many">servers</span> in view</span></div>'
            .'<div class="df-fleet-cells">'
            .$cell('online', 'Online').$cell('busy', 'Starting / stopping').$cell('offline', 'Offline')
            .'</div></div>';
    }

    /**
     * Filament colour scales while Deepfield is active, from resources/palette.json.
     *
     * One file feeds PHP, the stylesheet (through the --gray-* / --primary-*
     * variables Filament derives from these) and the contrast tests, so the
     * palette cannot drift between them. Filament picks each button's text shade
     * for contrast from these scales, which is why the stylesheet no longer sets
     * button text colours itself.
     *
     * @return array<string, array<int, string>>
     */
    public static function palette(): array
    {
        static $palette = null;

        if ($palette === null) {
            $decoded = json_decode((string) @file_get_contents(__DIR__.'/../resources/palette.json'), true);
            $palette = [];

            foreach (is_array($decoded) ? $decoded : [] as $role => $shades) {
                if (! is_array($shades) || str_starts_with((string) $role, '_')) {
                    continue;
                }

                foreach ($shades as $shade => $hex) {
                    if (is_string($hex) && preg_match('/^#[0-9a-f]{6}$/i', $hex)) {
                        $palette[$role][(int) $shade] = $hex;
                    }
                }
            }
        }

        return $palette;
    }

    /** @return array<string, mixed> */
    public function settings(): array
    {
        $settings = [];

        foreach (self::SETTINGS as $key => $spec) {
            $settings[$key] = self::coerce($key, config("deepfield.{$key}", $spec['default']));
        }

        return $settings;
    }

    /**
     * Head markup: settings for the scripts, and the favicon.
     *
     * Every value is from the allowlist in SETTINGS, and the JSON is escaped for
     * an attribute context, so nothing user-supplied reaches the page raw.
     */
    public function renderHead(): string
    {
        $settings = htmlspecialchars((string) json_encode($this->settings()), ENT_QUOTES, 'UTF-8');
        $favicon = htmlspecialchars(self::faviconDataUri(), ENT_QUOTES, 'UTF-8');

        return "<meta name=\"df-settings\" content=\"{$settings}\">\n"
            ."<link rel=\"icon\" type=\"image/svg+xml\" href=\"{$favicon}\">\n";
    }

    /** Aurora-orbit favicon. Literal `#` in the SVG: rawurlencode() does the escaping. */
    public static function faviconDataUri(): string
    {
        return 'data:image/svg+xml;utf8,'.rawurlencode(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
            .'<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1">'
            .'<stop offset="0" stop-color="#38e1ff"/>'
            .'<stop offset="0.5" stop-color="#5eead4"/>'
            .'<stop offset="1" stop-color="#a78bfa"/>'
            .'</linearGradient></defs>'
            .'<rect width="64" height="64" rx="14" fill="#050614"/>'
            .'<circle cx="32" cy="32" r="18" fill="none" stroke="url(#a)" stroke-width="3"/>'
            .'<circle cx="32" cy="32" r="4" fill="url(#a)"/>'
            .'</svg>'
        );
    }

    /**
     * Body markup: the two backdrop canvases plus the attributes the stylesheet
     * keys off.
     *
     * json_encode, not htmlspecialchars: entities are not decoded inside a
     * <script> element. coerce() has already reduced each value to one of the
     * allowlisted literals.
     */
    public function renderBody(): string
    {
        $settings = $this->settings();

        $attrs = [
            'data-df-scan'    => $settings['scanline_density'],
            // 'dark' keeps the terminal dark while the panel is light.
            'data-df-console' => $settings['console_always_dark'] ? 'dark' : 'auto',
            // Mirrors panel_colors so the stylesheet releases the coloured
            // buttons too, not only Filament's registered colour roles.
            'data-df-colors'  => $settings['panel_colors'] ? '1' : '0',
        ];

        $script = '';
        foreach ($attrs as $name => $value) {
            $script .= 'document.body.setAttribute('.json_encode($name).','.json_encode($value).');';
        }

        return '<canvas id="df-nebula" aria-hidden="true"></canvas>'
            .'<canvas id="df-starfield" aria-hidden="true"></canvas>'
            ."<script>{$script}</script>";
    }

    // HasPluginSettings ---------------------------------------------------

    public function getSettingsForm(): array
    {
        return [
            Section::make(trans('deepfield::strings.section_theme'))
                ->description(trans('deepfield::strings.section_theme_help'))
                ->collapsible()
                ->schema([
                    Select::make('theme_mode')
                        ->label(trans('deepfield::strings.theme_mode'))
                        ->helperText(trans('deepfield::strings.theme_mode_help'))
                        ->options([
                            'dark'   => trans('deepfield::strings.mode_dark'),
                            'light'  => trans('deepfield::strings.mode_light'),
                            'system' => trans('deepfield::strings.mode_system'),
                        ])
                        ->native(false)
                        ->required(),

                    Toggle::make('panel_colors')
                        ->label(trans('deepfield::strings.panel_colors'))
                        ->helperText(trans('deepfield::strings.panel_colors_help'))
                        ->inline(false),
                ]),

            Section::make(trans('deepfield::strings.section_background'))
                ->description(trans('deepfield::strings.section_background_help'))
                ->collapsible()
                ->schema([
                    Select::make('star_density')
                        ->label(trans('deepfield::strings.star_density'))
                        ->helperText(trans('deepfield::strings.star_density_help'))
                        ->options([
                            'off'    => trans('deepfield::strings.density_off'),
                            'low'    => trans('deepfield::strings.density_low'),
                            'medium' => trans('deepfield::strings.density_medium'),
                            'high'   => trans('deepfield::strings.density_high'),
                        ])
                        ->native(false)
                        ->required(),

                    Toggle::make('nebula_enabled')
                        ->label(trans('deepfield::strings.nebula_enabled'))
                        ->helperText(trans('deepfield::strings.nebula_enabled_help'))
                        ->live()
                        ->inline(false),

                    Select::make('nebula_hue')
                        ->label(trans('deepfield::strings.nebula_hue'))
                        ->helperText(trans('deepfield::strings.nebula_hue_help'))
                        ->options([
                            'violet' => trans('deepfield::strings.hue_violet'),
                            'teal'   => trans('deepfield::strings.hue_teal'),
                            'rose'   => trans('deepfield::strings.hue_rose'),
                        ])
                        ->native(false)
                        ->required()
                        ->visible(fn (Get $get) => (bool) $get('nebula_enabled')),
                ]),

            Section::make(trans('deepfield::strings.section_console'))
                ->description(trans('deepfield::strings.section_console_help'))
                ->collapsible()
                ->schema([
                    Select::make('terminal_palette')
                        ->label(trans('deepfield::strings.terminal_palette'))
                        ->helperText(trans('deepfield::strings.terminal_palette_help'))
                        ->options([
                            'cosmic'           => trans('deepfield::strings.palette_cosmic'),
                            'minecraft'        => trans('deepfield::strings.palette_minecraft'),
                            'solarized_aurora' => trans('deepfield::strings.palette_solarized'),
                            'nord_aurora'      => trans('deepfield::strings.palette_nord'),
                        ])
                        ->native(false)
                        ->required(),

                    Toggle::make('crt_bloom')
                        ->label(trans('deepfield::strings.crt_bloom'))
                        ->helperText(trans('deepfield::strings.crt_bloom_help'))
                        ->inline(false),

                    Select::make('scanline_density')
                        ->label(trans('deepfield::strings.scanline_density'))
                        ->helperText(trans('deepfield::strings.scanline_density_help'))
                        ->options([
                            'off'    => trans('deepfield::strings.scan_off'),
                            'fine'   => trans('deepfield::strings.scan_fine'),
                            'normal' => trans('deepfield::strings.scan_normal'),
                            'heavy'  => trans('deepfield::strings.scan_heavy'),
                        ])
                        ->native(false)
                        ->required(),

                    Toggle::make('console_always_dark')
                        ->label(trans('deepfield::strings.console_always_dark'))
                        ->helperText(trans('deepfield::strings.console_always_dark_help'))
                        ->inline(false),
                ]),

            Section::make(trans('deepfield::strings.section_motion'))
                ->description(trans('deepfield::strings.section_motion_help'))
                ->collapsible()
                ->schema([
                    Toggle::make('reduce_motion')
                        ->label(trans('deepfield::strings.reduce_motion'))
                        ->helperText(trans('deepfield::strings.reduce_motion_help'))
                        ->inline(false),
                ]),

            Section::make(trans('deepfield::strings.section_chrome'))
                ->description(trans('deepfield::strings.section_chrome_help'))
                ->collapsible()
                ->collapsed()
                ->schema([
                    Toggle::make('audio_cues')
                        ->label(trans('deepfield::strings.audio_cues'))
                        ->helperText(trans('deepfield::strings.audio_cues_help'))
                        ->inline(false),

                    Toggle::make('tab_title_suffix')
                        ->label(trans('deepfield::strings.tab_title_suffix'))
                        ->helperText(trans('deepfield::strings.tab_title_suffix_help'))
                        ->inline(false),
                ]),
        ];
    }

    public function getSettingsFormData(): array
    {
        return $this->settings();
    }

    public function saveSettings(array $data): void
    {
        // Fields hidden by ->visible() are absent from $data. Fall back to the value
        // currently in effect rather than the default, so collapsing a dependent
        // field (nebula hue while the fog is off) does not quietly reset it.
        $current = $this->settings();
        $values = [];

        foreach (self::SETTINGS as $key => $spec) {
            $raw = array_key_exists($key, $data) ? $data[$key] : $current[$key];
            $value = self::coerce($key, $raw);

            $values[$spec['env']] = $spec['type'] === 'bool'
                ? ($value ? 'true' : 'false')
                : $value;
        }

        $this->writeToEnvironment($values);

        Notification::make()
            ->title(trans('deepfield::strings.saved'))
            ->success()
            ->send();
    }
}
