<?php

declare(strict_types=1);

namespace Drupal\s360_base_theme;

use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\Template\Attribute;
use Drupal\book\BookInterface;
use Drupal\node\NodeInterface;

/**
 * Helper class for book operations.
 */
final class BookEntityHelper {

  /**
   * Gets a book's menu links below the book's root page.
   *
   * @param \Drupal\node\NodeInterface|\Drupal\book\BookInterface $node
   *   Any node in the book.
   * @param int $depth
   *   How many levels of links to include below the root; 1 is the top level.
   * @param bool $include_parent
   *   Whether to add the book's parent page as the first link.
   *
   * @return array|null
   *   An array with the 'menu' render array (links in #items) and its 'cache'
   *   metadata, or NULL when the node is not in a book or there are no links.
   */
  public static function getBookMenu(NodeInterface|BookInterface $node, int $depth = 1, bool $include_parent = FALSE): ?array {
    if (!static::isInBook($node)) {
      return NULL;
    }

    $bid = (int) $node->getBook()['bid'];

    /** @var \Drupal\book\BookManager $book_manager */
    $book_manager = \Drupal::service('book.manager');
    $root_link = $book_manager->loadBookLink($bid);

    if (!$root_link) {
      return NULL;
    }

    // The root is depth 1, so its children start at depth 2. Expanded, so the
    // whole tree to $depth is built, not only the active trail.
    $tree_data = $book_manager->bookTreeAllData($bid, $root_link, $depth + 1, NULL, TRUE);
    $tree = reset($tree_data);

    if (!is_array($tree) || empty($tree['below'])) {
      return NULL;
    }

    $menu = $book_manager->bookTreeOutput($tree['below']);

    if (empty($menu['#items'])) {
      return NULL;
    }

    // The tree is filtered by the current user's access to each page.
    $cache = CacheableMetadata::createFromRenderArray($menu);
    $cache->addCacheContexts(['user.permissions', 'user.node_grants:view']);

    // Recursively gathers the node IDs of every link, nested ones included.
    $collect_nids = static function (array $items) use (&$collect_nids): array {
      $nids = [];

      foreach ($items as $nid => $item) {
        $nids[] = $nid;
        $nids = array_merge($nids, $collect_nids($item['below'] ?? []));
      }

      return $nids;
    };

    $nodes = \Drupal::entityTypeManager()
      ->getStorage('node')
      ->loadMultiple($collect_nids($menu['#items']));

    static::addBookTitleOverrides($menu['#items'], $nodes, $cache);

    if ($include_parent && ($parent = static::getBookParent($node, $cache))) {
      // Keyed by node ID, like the other links.
      $menu['#items'] = [
        $parent['entity']->id() => [
          'title' => $parent['title'],
          'title_override' => $parent['title_override'],
          'url' => $parent['url'],
          'attributes' => new Attribute([
            'class' => 'menu__item--parent',
          ]),
          'below' => [],
          'in_active_trail' => FALSE,
          'is_expanded' => FALSE,
          'is_collapsed' => FALSE,
        ],
      ] + $menu['#items'];
    }

    return [
      'menu' => $menu,
      'cache' => $cache,
    ];
  }

  /**
   * Gets the root page of a node's book as link parts.
   *
   * @param \Drupal\node\NodeInterface|\Drupal\book\BookInterface $node
   *   Any node in the book.
   * @param \Drupal\Core\Cache\CacheableMetadata|null $cache
   *   Receives the cache metadata of the root and the access check, even when
   *   no parent is returned, so the caller can bubble it.
   *
   * @return array|null
   *   An array with 'title', 'title_override' (NULL when empty), 'url' and
   *   'cache', or NULL when the node is not in a book, or the root is missing
   *   or not viewable by the current user.
   */
  public static function getBookParent(NodeInterface|BookInterface $node, ?CacheableMetadata $cache = NULL): ?array {
    if (!static::isInBook($node)) {
      return NULL;
    }

    $parent = \Drupal::entityTypeManager()
      ->getStorage('node')
      ->load((int) $node->getBook()['bid']);

    if (!$parent instanceof NodeInterface) {
      return NULL;
    }

    $access = $parent->access('view', NULL, TRUE);
    $parent_cache = CacheableMetadata::createFromObject($parent)->addCacheableDependency($access);
    $cache?->addCacheableDependency($parent_cache);

    if (!$access->isAllowed()) {
      return NULL;
    }

    $title_override = static::getBookTitleOverride($parent);

    return [
      'entity' => $parent,
      'title' => $parent->label(),
      'title_override' => $title_override,
      'url' => NodeEntityHelper::getNodeUrl($parent),
      'cache' => $parent_cache,
    ];
  }

  /**
   * Checks whether a node is part of a book tree, root included.
   *
   * @param \Drupal\node\NodeInterface|\Drupal\book\BookInterface $node
   *   The current node entity to check.
   *
   * @return bool
   *   TRUE if the node is part of a book, FALSE otherwise.
   */
  public static function isInBook(NodeInterface|BookInterface $node): bool {
    if (!$node instanceof BookInterface) {
      return FALSE;
    }

    // Nodes can be an allowed book type, but if getBook return empty they are
    // not part of a book tree.
    return !empty($node->getBook());
  }

  /**
   * Checks whether a node is the root page of its book.
   *
   * @param \Drupal\node\NodeInterface|\Drupal\book\BookInterface $node
   *   The current node entity to check.
   *
   * @return bool
   *   TRUE if the node is the book's root, FALSE otherwise.
   */
  public static function isBookRoot(NodeInterface|BookInterface $node): bool {
    return static::isInBook($node) && (int) $node->getBook()['bid'] === (int) $node->id();
  }

  /**
   * Reads a node's book title override.
   *
   * @param \Drupal\node\NodeInterface $node
   *   The node.
   *
   * @return string|null
   *   The override, or NULL when the field is missing or empty.
   */
  private static function getBookTitleOverride(NodeInterface $node): ?string {
    $field = ThemeHelper::validateField($node, 'field_book_title_override');

    return $field ? ($field->getString() ?: NULL) : NULL;
  }

  /**
   * Recursively sets each menu link's 'title_override' from its node.
   *
   * Adds each node to the cache, so editing the override invalidates the menu.
   *
   * @param array $items
   *   The menu items, keyed by node ID, passed by reference.
   * @param \Drupal\node\NodeInterface[] $nodes
   *   The loaded nodes, keyed by node ID.
   * @param \Drupal\Core\Cache\CacheableMetadata $cache
   *   Receives the cache metadata of the nodes.
   */
  private static function addBookTitleOverrides(array &$items, array $nodes, CacheableMetadata $cache): void {
    foreach ($items as $nid => &$item) {
      $item['title_override'] = NULL;

      if (isset($nodes[$nid])) {
        $cache->addCacheableDependency($nodes[$nid]);
        $item['title_override'] = static::getBookTitleOverride($nodes[$nid]);
      }

      if (!empty($item['below'])) {
        static::addBookTitleOverrides($item['below'], $nodes, $cache);
      }
    }
    unset($item);
  }

}
