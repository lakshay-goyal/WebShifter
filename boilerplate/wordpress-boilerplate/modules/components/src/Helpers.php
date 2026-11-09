<?php
/**
 * Public PHP API for the component package.
 *
 * These helpers are global on purpose: themes and other service blocks call
 * agency_component() without importing a namespace.
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

if (!function_exists('agency_component')) {
    /**
     * Render a component and return its HTML.
     *
     * @param array<string, mixed> $args
     */
    function agency_component(string $name, array $args = []): string
    {
        return \Agency\Modules\Components\Renderer::render($name, $args);
    }
}

if (!function_exists('agency_the_component')) {
    /**
     * Render a component directly to the output buffer.
     *
     * @param array<string, mixed> $args
     */
    function agency_the_component(string $name, array $args = []): void
    {
        echo agency_component($name, $args); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Renderer escapes its template output.
    }
}

if (!function_exists('agency_component_icon')) {
    /**
     * Render one trusted icon from the shared set.
     *
     * @param array<string, mixed> $args
     */
    function agency_component_icon(string $name, array $args = []): string
    {
        return \Agency\Modules\Components\Icons::svg($name, $args);
    }
}

if (!function_exists('agency_component_registry')) {
    /**
     * @return array<string, array<string, mixed>>
     */
    function agency_component_registry(): array
    {
        return \Agency\Modules\Components\Registry::all();
    }
}
