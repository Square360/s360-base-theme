<?php

declare(strict_types=1);

namespace Drupal\s360_base_theme\Hook;

use Drupal\Core\Hook\Attribute\Hook;
use Drupal\Core\Render\Markup;
use Drupal\s360_base_theme\ThemeHelper;

/**
 * Hook implementations for views preprocessing.
 *
 * This class provides centralized views preprocessing functionality. Each view
 * or view display can have its own protected preprocessing method.
 *
 * View-specific methods:
 * @code
 * protected function preprocessView[ViewId](
 *  array &$variables,
 *  ViewExecutable $view
 * )
 * protected function preprocessView[ViewId][DisplayId](
 *  array &$variables,
 *  ViewExecutable $view
 * )
 * @endcode
 */
final class ViewsHooks {

  /**
   * Implements hook_preprocess_views_view().
   */
  #[Hook('preprocess_views_view')]
  public function preprocessViewsView(array &$variables): void {
    /** @var \Drupal\views\ViewExecutable $view */
    $view = $variables['view'];
    $view_style_plugin = $view->style_plugin;
    $view_plugin_id = $view_style_plugin->getPluginId();
    $view_id = $view->id();
    $view_current_display = $view->current_display;
    $view_total_rows = $view->total_rows ?? 0;

    if ($view_total_rows) {
      $variables['attributes']['style'] = "--view--total-rows: {$view_total_rows}";
    }

    // Wrap the view results within a class for better styling control.
    if (isset($variables['header']['result']['#markup'])) {
      $view_header_result = &$variables['header']['result'];

      $view_header_result['#markup'] = Markup::create(
        '<div class="view__results">' . $view_header_result['#markup'] . '</div>'
      );
    }

    /*
     * Key is view machine name.
     * Value is array of displays in that view.
     * Example:
     *  'view_machine_name' => [
     *    'display_id',
     *  ]
     */
    $views_to_skip_animation = [];

    if (isset($views_to_skip_animation[$view_id])) {
      $displays_to_skip = $views_to_skip_animation[$view_id];

      if (in_array($view_current_display, $displays_to_skip)) {
        $variables['attributes']['data-no-animation'] = '';
      }
    }

    // Remove the pager if there are no items.
    if (!$view->pager?->total_items) {
      unset($variables['pager']);
    }

    $view_formats = [
      'grid' => 'grid',
      'html_list' => 'list',
      'table' => 'table',
      'default' => 'unformatted',
    ];

    $variables['format'] = $view_formats[$view_plugin_id] ?? NULL;

    if ($view_plugin_id == 'grid') {
      if (isset($view_style_plugin->options['columns'])) {
        $variables['columns'] = $view_style_plugin->options['columns'];
      }
    }

    $view_method = 'preprocessView' . ThemeHelper::toPascalCase($view_id);
    if (method_exists($this, $view_method)) {
      $this->$view_method($variables, $view);
    }

    $view_display_method = 'preprocessView' . ThemeHelper::toPascalCase("{$view_id}{$view_current_display}");
    if (method_exists($this, $view_display_method)) {
      $this->$view_display_method($variables, $view);
    }
  }

}
