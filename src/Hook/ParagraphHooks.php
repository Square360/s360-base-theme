<?php

declare(strict_types=1);

namespace Drupal\s360_base_theme\Hook;

use Drupal\Component\Utility\Html;
use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\Entity\EntityDisplayRepositoryInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Hook\Attribute\Hook;
use Drupal\Core\Menu\MenuLinkTreeInterface;
use Drupal\Core\Menu\MenuTreeParameters;
use Drupal\Core\Render\Markup;
use Drupal\Core\Session\AccountProxyInterface;
use Drupal\media\MediaInterface;
use Drupal\menu_link_content\Entity\MenuLinkContent;
use Drupal\node\NodeInterface;
use Drupal\paragraphs\ParagraphInterface;
use Drupal\s360_base_theme\BookEntityHelper;
use Drupal\s360_base_theme\ParagraphsEntityHelper;
use Drupal\s360_base_theme\ThemeHelper;

/**
 * Hook implementations for paragraphs preprocessing.
 *
 * This class provides centralized paragraphs preprocessing functionality. Each
 * paragraph type should have its own protected preprocessing method.
 *
 * Paragraphs-specific methods:
 * @code
 * protected function preprocess[BundleName](
 *  array &$variables,
 *  ParagraphInterface $paragraph
 * )
 * @endcode
 */
final class ParagraphHooks {

  /**
   * Constructs a new ParagraphHooks instance.
   *
   * @param \Drupal\Core\Menu\MenuLinkTreeInterface $menuLinkTree
   *   The menu link tree service.
   * @param \Drupal\Core\Session\AccountProxyInterface $currentUser
   *   The current user service.
   * @param \Drupal\Core\Entity\EntityDisplayRepositoryInterface $entityDisplayRepository
   *   The entity display repository service.
   * @param \Drupal\Core\Entity\EntityTypeManagerInterface $entityTypeManager
   *   The entity type manager service.
   */
  public function __construct(
    private readonly MenuLinkTreeInterface $menuLinkTree,
    private readonly AccountProxyInterface $currentUser,
    private readonly EntityDisplayRepositoryInterface $entityDisplayRepository,
    private readonly EntityTypeManagerInterface $entityTypeManager,
  ) {}

  /**
   * Implements hook_preprocess_paragraph().
   */
  #[Hook('preprocess_paragraph')]
  public function preprocessParagraph(array &$variables): void {
    /** @var \Drupal\paragraphs\ParagraphInterface $paragraph */
    $paragraph = $variables['paragraph'];
    $paragraph_bundle = $paragraph->bundle();

    $variables['attributes']['id'] = Html::getClass("paragraph-{$paragraph_bundle}-{$paragraph->id()}");

    $paragraph_bundle_method = 'preprocess' . ThemeHelper::toPascalCase($paragraph_bundle);
    if (method_exists($this, $paragraph_bundle_method)) {
      $this->$paragraph_bundle_method($variables, $paragraph);
    }
  }

  /**
   * Preprocesses document_list paragraph variables.
   *
   * @param array $variables
   *   The paragraph variables array being preprocessed.
   * @param \Drupal\paragraphs\ParagraphInterface $paragraph
   *   The Document List paragraph entity.
   */
  protected function preprocessDocumentList(&$variables, ParagraphInterface $paragraph): void {
    $variables['documents'] = '';
  }

  /**
   * Preprocesses curated_content paragraph variables.
   *
   * @param array $variables
   *   The paragraph variables array being preprocessed.
   * @param \Drupal\paragraphs\ParagraphInterface $paragraph
   *   The Curated Content paragraph entity.
   */
  protected function preprocessCuratedContent(&$variables, ParagraphInterface $paragraph): void {
    $field_content_view_mode = ThemeHelper::validateField($paragraph, 'field_content_view_mode');
    $field_ern_content = ThemeHelper::validateField($paragraph, 'field_ern_content');

    // Show error message if fields are missing or empty.
    if (!$field_content_view_mode || !$field_ern_content) {
      if ($this->currentUser->isAnonymous()) {
        return;
      }

      $variables['curated_node'] = [
        '#type' => 'inline_template',
        '#template' => '{% trans %}Node was deleted and cannot be displayed.{% endtrans %}',
      ];

      return;
    }

    $field_content_view_mode_string = (string) $field_content_view_mode->getString();

    /** @var \Drupal\node\NodeInterface $node */
    $node = $field_ern_content->entity;
    $node_bundle = $node->bundle();
    $node_title = $node->label();

    // User does not have access to view this node.
    if (!$node->access('view')) {
      return;
    }

    $entity_display_repository = $this->entityDisplayRepository->getViewModeOptionsByBundle('node', $node_bundle);

    $all_view_modes = array_keys($entity_display_repository);

    // Invalid view mode for node bundle.
    if (!in_array($field_content_view_mode_string, $all_view_modes)) {
      if ($this->currentUser->isAnonymous()) {
        return;
      }

      $paragraph->status = FALSE;

      $variables['curated_node'] = [
        '#type' => 'inline_template',
        '#template' => '{% trans %}Node: <strong>"{{ node_title }}"</strong> cannot be display using view mode: <strong>{{ node_view_mode }}</strong>.{% endtrans %}',
        '#context' => [
          'node_title' => $node_title,
          'node_view_mode' => $field_content_view_mode_string,
        ],
      ];

      return;
    }

    $view_builder = $this->entityTypeManager->getViewBuilder('node');
    $variables['curated_node'] = $view_builder->view($node, $field_content_view_mode_string);

    $variables['#cache']['tags'] = $node->getCacheTags();
    $variables['#cache']['contexts'] = $node->getCacheContexts();
    $variables['#cache']['max-age'] = $node->getCacheMaxAge();
  }

  /**
   * Preprocesses embed_code paragraph variables.
   *
   * @param array $variables
   *   The paragraph variables array being preprocessed.
   * @param \Drupal\paragraphs\ParagraphInterface $paragraph
   *   The Embed Code paragraph entity.
   */
  protected function preprocessEmbedCode(array &$variables, ParagraphInterface $paragraph): void {
    $field_embedded_media = ThemeHelper::validateField($paragraph, 'field_embedded_media');
    if (!$field_embedded_media) {
      return;
    }

    $first_item = $field_embedded_media->first();
    if (!$first_item) {
      return;
    }

    $field_embedded_media_value = $first_item->getValue();
    $embed_type_raw = (string) ($field_embedded_media_value['first'] ?? '');
    $embed_code_raw = (string) ($field_embedded_media_value['second'] ?? '');

    if ($embed_type_raw === '' || $embed_code_raw === '') {
      return;
    }

    $variables['embed_code'] = Markup::create($embed_code_raw);
    $variables['embed_type'] = Html::getClass($embed_type_raw);
  }

  /**
   * Preprocesses in_this_section paragraph variables.
   *
   * @param array $variables
   *   The paragraph variables array being preprocessed.
   * @param \Drupal\paragraphs\ParagraphInterface $paragraph
   *   The In This Section paragraph entity.
   */
  protected function preprocessInThisSection(array &$variables, ParagraphInterface $paragraph): void {
    // If no target menu is set, default to "main".
    $field_target_menu = ThemeHelper::validateField($paragraph, 'field_target_menu');
    $field_target_menu = $field_target_menu?->getString() ?: 'main';

    if ($field_target_menu === 'book') {
      $parent_node = $paragraph->getParentEntity();

      if (!$parent_node instanceof NodeInterface) {
        return;
      }

      $book_menu = BookEntityHelper::getBookMenu($parent_node);

      // The page is not in a book, or the book has no links.
      if (!$book_menu) {
        return;
      }

      $menu = $book_menu['menu'];
      $extra_cache = $book_menu['cache'];
    }
    else {
      $parent_entity = $paragraph->getParentEntity();

      if (!$parent_entity instanceof NodeInterface) {
        return;
      }

      $menu_for_current_node = [];

      $menu_link_content_query = $this->entityTypeManager->getStorage('menu_link_content')->getQuery()
        ->condition('link.uri', 'entity:node/' . $parent_entity->id())
        ->condition('menu_name', $field_target_menu)
        ->sort('id', 'ASC')
        ->accessCheck(TRUE)
        ->range(0, 1);

      $menu_link_content_query_result = $menu_link_content_query->execute();
      $menu_link_id = !empty($menu_link_content_query_result)
        ? reset($menu_link_content_query_result)
        : FALSE;

      if ($menu_link_id) {
        $menu_link = MenuLinkContent::load($menu_link_id);

        $menu_for_current_node = [
          'entity_id' => $menu_link->id(),
          'id' => $menu_link->getPluginId(),
          'title' => $menu_link->getTitle(),
          'menu_name' => $menu_link->getMenuName(),
          'parent' => $menu_link->getParentId(),
        ];
      }

      // The page is not in the menu, so there is nothing to show.
      if (empty($menu_for_current_node['id'])) {
        return;
      }

      $parameters = new MenuTreeParameters();
      $parameters->setMinDepth(1);
      $parameters->setMaxDepth(1);
      $parameters->setRoot($menu_for_current_node['id']);

      $menu_links = $this->menuLinkTree->load($menu_for_current_node['menu_name'], $parameters);

      // No children below the current page, so show its siblings instead.
      if (!$menu_links) {
        // A top-level page has no parent to take siblings from.
        if (empty($menu_for_current_node['parent'])) {
          return;
        }

        $parameters->excludeRoot();
        $parameters->setRoot($menu_for_current_node['parent']);

        $menu_links = $this->menuLinkTree->load($menu_for_current_node['menu_name'], $parameters);
      }

      $manipulators = [
        ['callable' => 'menu.default_tree_manipulators:checkAccess'],
        ['callable' => 'menu.default_tree_manipulators:generateIndexAndSort'],
      ];

      $menu_links = $this->menuLinkTree->transform($menu_links, $manipulators);
      $menu = $this->menuLinkTree->build($menu_links);

      $menu['#cache']['contexts'][] = 'url.path';
      $menu['#cache']['tags'][] = 'config:system.menu.' . $menu_for_current_node['menu_name'];
      $extra_cache = NULL;
    }

    $variables['menu'] = ThemeHelper::buildMenuBlock($menu, 'in-this-section', $extra_cache);
  }

  /**
   * Preprocesses views_reference paragraph variables.
   *
   * @param array $variables
   *   The paragraph variables array being preprocessed.
   * @param \Drupal\paragraphs\ParagraphInterface $paragraph
   *   The Views Reference paragraph entity.
   */
  protected function preprocessViewsReference(array &$variables, ParagraphInterface $paragraph): void {
    // Add the url (complete) as a cache context to field_views_reference.
    $variables['content']['field_views_reference']['#cache']['contexts'][] = 'url';
  }

  /**
   * Preprocesses image paragraph variables.
   *
   * @param array $variables
   *   The paragraph variables array being preprocessed.
   * @param \Drupal\paragraphs\ParagraphInterface $paragraph
   *   The Image paragraph entity.
   */
  protected function preprocessImage(array &$variables, ParagraphInterface $paragraph): void {
    ParagraphsEntityHelper::processImageCaption($paragraph);

    $field_aspect_ratio = ThemeHelper::validateField($paragraph, 'field_aspect_ratio');
    $field_erm_image = ThemeHelper::validateField($paragraph, 'field_erm_image');

    // Override field_media_image display with aspect ratio-specific responsive
    // image style.
    if ($field_aspect_ratio && $field_erm_image) {
      $media = $field_erm_image->entity;

      if (!$media instanceof MediaInterface) {
        return;
      }

      // Skipping the override on denied access leaves the default field
      // rendering, which does its own access check.
      $access = $media->access('view', NULL, TRUE);

      if (!$access->isAllowed()) {
        return;
      }

      // Render the media entity normally with its default display.
      $media_view_builder = ThemeHelper::entityTypeManager()->getViewBuilder('media');
      $media_render = $media_view_builder->view($media, 'default');

      // Replace the image field with aspect ratio-specific image style.
      if ($field_media_image = ThemeHelper::validateField($media, 'field_media_image')) {
        $media_render['field_media_image'] = $field_media_image->view([
          'type' => 'image_style',
          'label' => 'hidden',
          'settings' => [
            'image_style' => $field_aspect_ratio->getString(),
          ],
        ]);

        CacheableMetadata::createFromRenderArray($media_render)
          ->addCacheableDependency($access)
          ->applyTo($media_render);

        $variables['image'] = $media_render;
      }
    }
  }

}
