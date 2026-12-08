<?php

declare(strict_types=1);

namespace Drupal\s360_base_theme\Hook;

use Drupal\Core\Hook\Attribute\Hook;
use Symfony\Component\HttpFoundation\RequestStack;

/**
 * Hook implementations for theme suggestions.
 */
final class ThemeSuggestionsHooks {

  public function __construct(private readonly RequestStack $requestStack) {}

  /**
   * Implements hook_theme_suggestions_page_alter().
   */
  #[Hook('theme_suggestions_page_alter')]
  public function themeSuggestionsPageAlter(array &$suggestions, array $variables): void {
    $exception = $this->requestStack->getCurrentRequest()->attributes->get('exception');

    if (!is_null($exception)) {
      $suggestions[] = 'page__' . (string) $exception->getStatusCode();
    }

    // Add content type suggestions.
    if ($node = $this->requestStack->getCurrentRequest()->attributes->get('node')) {
      array_splice($suggestions, 1, 0, 'page__node__' . $node->getType());
    }
  }

  /**
   * Implements hook_theme_suggestions_taxonomy_term_alter().
   */
  #[Hook('theme_suggestions_taxonomy_term_alter')]
  public function themeSuggestionsTaxonomyTermAlter(array &$suggestions, array $variables): void {
    /** @var \Drupal\taxonomy\Entity\Term $term */
    $term = $variables['elements']['#taxonomy_term'];
    $term_bundle = $term->bundle();

    $view_mode = strtr($variables['elements']['#view_mode'], '.', '_');

    $suggestions = array_merge($suggestions, [
      "taxonomy_term__{$view_mode}",
      "taxonomy_term__{$term_bundle}",
      "taxonomy_term__{$term_bundle}__{$view_mode}",
      "taxonomy_term__{$term->id()}",
      "taxonomy_term__{$term->id()}__{$view_mode}",
    ]);
  }

  /**
   * Implements hook_theme_suggestions_container_alter().
   */
  #[Hook('theme_suggestions_container_alter')]
  public function themeSuggestionsContainerAlter(array &$suggestions, array $variables): void {
    if (!isset($variables['element']['#type'])) {
      return;
    }

    if ($variables['element']['#type'] == 'view') {
      $container_type = $variables['element']['#type'];
      $container_name = $variables['element']['#name'];

      $suggestions = array_merge($suggestions, [
        "container__{$container_type}",
        "container__{$container_type}__{$container_name}",
        "container__{$container_type}__{$container_name}__{$variables['element']['#display_id']}",
      ]);
    }
  }

  /**
   * Implements hook_theme_suggestions_form_alter().
   */
  #[Hook('theme_suggestions_form_alter')]
  public function themeSuggestionsFormAlter(array &$suggestions, array $variables): void {
    $suggestions[] = 'form__' . str_replace('-', '_', $variables['element']['#id']);
  }

}
