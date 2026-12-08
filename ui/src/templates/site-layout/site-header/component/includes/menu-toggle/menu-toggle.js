import './menu-toggle.scss';

Drupal.behaviors.menuToggle = {
  attach(context) {
    const [menuToggle] = once('menu-toggle', '[data-js="menu-toggle"]', context);
    if (!menuToggle) return;

    const handleMenuToggleClose = () => {
      menuToggle.setAttribute('aria-expanded', 'false');
    }

    /**
     * **************************************************
     * Listeners
     */

    document.addEventListener('menu-toggle-close', handleMenuToggleClose, { passive: true });

    menuToggle.addEventListener('click', () => {
      const expanded = menuToggle.getAttribute('aria-expanded') !== 'true';

      menuToggle.setAttribute('aria-expanded', String(expanded));

      menuToggle.dispatchEvent(new CustomEvent('menu-toggle', {
        bubbles: true,
        detail: { expanded },
      }));
    });
  }
}
