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
use Illuminate\Foundation\Vite;
use Throwable;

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
        'console_stock_charts' => [
            'env' => 'DEEPFIELD_CONSOLE_STOCK_CHARTS',
            'type' => 'bool',
            'default' => false,
        ],
        'console_marks' => [
            'env' => 'DEEPFIELD_CONSOLE_MARKS',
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
        'card_entrance' => [
            'env' => 'DEEPFIELD_CARD_ENTRANCE',
            'type' => 'bool',
            'default' => true,
        ],
        'favicon' => [
            'env' => 'DEEPFIELD_FAVICON',
            'type' => 'bool',
            'default' => true,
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

    /** What the panel's Vite build makes from this plugin. */
    public const VITE_ENTRIES = [
        'plugins/deepfield/resources/css/deepfield.css',
        'plugins/deepfield/resources/js/head.js',
        'plugins/deepfield/resources/js/deepfield.js',
    ];

    /**
     * Empty until the assets are built. Replacing the panel's files (a new
     * Docker image, a manual update) drops every plugin's built assets, and
     * asking Vite for a missing one is a 500 on every page, sign-in included.
     *
     * @return array<string>
     */
    public function getThemeViteEntry(): array
    {
        return self::assetsBuilt() ? self::VITE_ENTRIES : [];
    }

    /** Whether the panel's current build has every entry. */
    public static function assetsBuilt(): bool
    {
        try {
            foreach (self::VITE_ENTRIES as $entry) {
                app(Vite::class)->asset($entry);
            }

            return true;
        } catch (Throwable) {
            return false;
        }
    }

    /** @return array<string, Closure> */
    public function getThemeRenderHooks(): array
    {
        // Markup without its stylesheet would only litter the stock panel.
        return [
            PanelsRenderHook::HEAD_END   => fn (): string => self::assetsBuilt() ? $this->renderHead() : '',
            PanelsRenderHook::BODY_START => fn (): string => self::assetsBuilt() ? $this->renderBody() : '',
            PanelsRenderHook::PAGE_HEADER_WIDGETS_BEFORE => fn (array $scopes = []): string => self::assetsBuilt() ? $this->renderFleet($scopes).$this->renderTelemetry($scopes) : '',
        ];
    }

    /** The server list's page class, named as a string so the theme loads without it. */
    public const SERVER_LIST_PAGE = 'App\\Filament\\App\\Resources\\Servers\\Pages\\ListServers';

    /** The server console page's class. */
    public const CONSOLE_PAGE = 'App\\Filament\\Server\\Pages\\Console';

    /**
     * Live telemetry on the server console: an empty frame and canvas that
     * deepfield.js draws as ring gauges for CPU, memory and disk over bands
     * for CPU and memory, network and disk I/O. Network and disk I/O are not
     * in the readouts, so the canvas is an image whose label deepfield.js
     * keeps current.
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
            .'<canvas class="df-tele-canvas" role="img" aria-label="Live telemetry: waiting for the server"></canvas>'
            .'</section>';
    }

    /** Above this many servers, statuses come from the cache only (no daemon calls). */
    public const LIVE_STATUS_LIMIT = 100;

    /**
     * Pelican's server and container states, grouped the way the fleet strip
     * counts them. A state not listed here (a future one) counts as busy.
     */
    public const STATE_BUCKETS = [
        'running' => 'online',
        'starting' => 'busy', 'stopping' => 'busy', 'restarting' => 'busy', 'removing' => 'busy',
        'paused' => 'busy', 'installing' => 'busy', 'restoring_backup' => 'busy',
        'offline' => 'offline', 'exited' => 'offline', 'dead' => 'offline', 'created' => 'offline',
        'suspended' => 'unavailable', 'install_failed' => 'unavailable', 'reinstall_failed' => 'unavailable',
        'missing' => 'unavailable', 'unknown' => 'unknown',
    ];

    public static function bucket(string $state): string
    {
        return self::STATE_BUCKETS[$state] ?? 'busy';
    }

    /**
     * The server list's header: a one-line description, the fleet strip, and
     * the data deepfield.js needs to dress the cards. wire:ignore keeps
     * Livewire's morph from clearing what the script fills in.
     *
     * The strip counts the whole ownership group (My / Others / All), not the
     * page in view, so it holds still while you page or search. Cards on the
     * page then override their own entry with the state they poll live.
     *
     * @param  array<int, string>  $scopes
     */
    public function renderFleet(array $scopes = []): string
    {
        if (! in_array(self::SERVER_LIST_PAGE, $scopes, true)) {
            return '';
        }

        $t = fn (string $key): string => e(trans('deepfield::strings.'.$key));

        // Rendered visible, at its final size, so nothing below it moves when
        // the script fills in the counts. The unavailable cell is there from
        // the start when any server could need it.
        $data = $this->fleetData();
        $anyUnavailable = in_array('unavailable', array_column($data['servers'], 'bucket'), true);

        $cell = fn (string $key, string $label, bool $dot = true): string => '<div class="df-fleet-cell" data-df-cell="'.$key.'"'.($key === 'unavailable' && ! $anyUnavailable ? ' hidden' : '').'>'
            .($dot ? '<i class="df-fleet-dot" aria-hidden="true"></i>' : '')
            .'<b class="df-fleet-n" data-df-n="'.$key.'">–</b>'
            .'<span class="df-fleet-label">'.$label.'</span></div>';

        return '<div id="df-fleet" class="df-fleet" wire:ignore>'
            .'<p class="df-fleet-lede">'.$t('fleet_lede').'</p>'
            .'<div class="df-fleet-strip" role="group" aria-label="'.$t('fleet_label').'">'
            .$cell('total', $t('fleet_total'), false)
            .$cell('online', $t('fleet_online'))
            .$cell('busy', $t('fleet_busy'))
            .$cell('offline', $t('fleet_offline'))
            .$cell('unavailable', $t('fleet_unavailable'))
            .'</div>'
            .'<script type="application/json" id="df-fleet-data">'.self::json($data).'</script>'
            .'</div>';
    }

    /**
     * JSON that is safe inside a <script> element: no raw <, >, &, or quotes,
     * so a value can never close the element or open another.
     */
    public static function json(mixed $value): string
    {
        return (string) json_encode($value, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
    }

    /**
     * Every server the viewer can open, keyed by the short id in its console
     * URL: database id (what Pelican's powerAction listener binds), egg name,
     * whether the viewer owns it, its state, and the power signals the viewer
     * may send. Permission and state are checked again by Pelican when the
     * signal is sent; these only decide which buttons to show.
     *
     * @return array{servers: array<string, array<string, mixed>>, labels: array<string, mixed>}
     */
    public function fleetData(): array
    {
        $servers = [];

        try {
            $user = user();
            $query = $user?->accessibleServers();

            if ($user !== null && $query !== null) {
                $all = $query->with(['egg', 'node', 'transfer'])->get();
                $live = $all->count() <= self::LIVE_STATUS_LIMIT;
                $start = \App\Enums\SubuserPermission::ControlStart;
                $stop = \App\Enums\SubuserPermission::ControlStop;

                foreach ($all as $server) {
                    $state = self::stateOf($server, $live);
                    $servers[(string) $server->uuid_short] = [
                        'id' => $server->id,
                        'egg' => (string) ($server->egg->name ?? ''),
                        'mine' => $server->owner_id === $user->id,
                        'state' => $state,
                        'bucket' => self::bucket($state),
                        'conflict' => $server->isInConflictState(),
                        'start' => $user->can($start, $server),
                        'stop' => $user->can($stop, $server),
                    ];
                }
            }
        } catch (Throwable) {
            // No user, no database, or a newer Pelican with a different shape:
            // the cards still render, just without Deepfield's power buttons.
            $servers = [];
        }

        return ['servers' => $servers, 'labels' => $this->cardLabels()];
    }

    /** The state string for a server: its own state first, then the daemon's (cached only past the limit). */
    protected static function stateOf(object $server, bool $live): string
    {
        if ($server->status !== null) {
            return (string) $server->status->value;
        }

        if ($live) {
            return (string) $server->retrieveStatus()->value;
        }

        $cached = cache()->get("servers.{$server->uuid}.status");

        return is_object($cached) && isset($cached->value) ? (string) $cached->value : 'unknown';
    }

    /** @return array<string, mixed> */
    protected function cardLabels(): array
    {
        $t = fn (string $key): string => trans('deepfield::strings.'.$key);
        $states = [];

        foreach (array_keys(self::STATE_BUCKETS) as $state) {
            $key = 'server/console.status.'.$state;
            $label = trans($key);
            $states[$state] = $label !== $key ? $label : ucwords(str_replace('_', ' ', $state));
        }

        return [
            'cpu' => $t('card_cpu'),
            'memory' => $t('card_memory'),
            'disk' => $t('card_disk'),
            'of' => $t('card_of'),
            'unlimited' => $t('card_unlimited'),
            'share' => $t('card_share'),
            'console' => $t('card_console'),
            'start' => trans('server/console.power_actions.start'),
            'stop' => trans('server/console.power_actions.stop'),
            'sending' => $t('card_sending'),
            'confirm_title' => $t('card_confirm_title'),
            'confirm_body' => $t('card_confirm_body'),
            'cancel' => $t('card_cancel'),
            'states' => $states,
        ];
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
        $head = "<meta name=\"df-settings\" content=\"{$settings}\">\n";

        if ($this->ownFavicon()) {
            $favicon = htmlspecialchars(self::faviconDataUri(), ENT_QUOTES, 'UTF-8');
            $head .= "<link rel=\"icon\" type=\"image/svg+xml\" href=\"{$favicon}\">\n";
        }

        return $head;
    }

    /** Pelican's own icon: any other value of APP_FAVICON is the admin's choice. */
    public const STOCK_FAVICON = '/pelican.ico';

    /** Deepfield's icon stands in for Pelican's stock one only, never for a custom one (#42). */
    public function ownFavicon(): bool
    {
        return $this->settings()['favicon'] && in_array(config('app.favicon'), [null, '', self::STOCK_FAVICON], true);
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
     * Body markup: the aurora field, the two backdrop canvases, and the
     * attributes the stylesheet keys off.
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
            // '0' hides Pelican's four stock console charts; other widgets stay.
            'data-df-stock-charts' => $settings['console_stock_charts'] ? '1' : '0',
            // '0' shows the server cards at once, with no entrance.
            'data-df-entrance' => $settings['card_entrance'] ? '1' : '0',
        ];

        $script = '';
        foreach ($attrs as $name => $value) {
            $script .= 'document.body.setAttribute('.json_encode($name).','.json_encode($value).');';
        }

        return '<div id="df-aurora" aria-hidden="true"></div>'
            .'<canvas id="df-nebula" aria-hidden="true"></canvas>'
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

                    Toggle::make('console_stock_charts')
                        ->label(trans('deepfield::strings.console_stock_charts'))
                        ->helperText(trans('deepfield::strings.console_stock_charts_help'))
                        ->inline(false),

                    Toggle::make('console_marks')
                        ->label(trans('deepfield::strings.console_marks'))
                        ->helperText(trans('deepfield::strings.console_marks_help'))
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

                    Toggle::make('card_entrance')
                        ->label(trans('deepfield::strings.card_entrance'))
                        ->helperText(trans('deepfield::strings.card_entrance_help'))
                        ->inline(false),
                ]),

            Section::make(trans('deepfield::strings.section_chrome'))
                ->description(trans('deepfield::strings.section_chrome_help'))
                ->collapsible()
                ->collapsed()
                ->schema([
                    Toggle::make('favicon')
                        ->label(trans('deepfield::strings.favicon'))
                        ->helperText(trans('deepfield::strings.favicon_help'))
                        ->inline(false),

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
