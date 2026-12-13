import './site-header.scss';

import { TabTrap } from 'utils/TabTrap';

Drupal.behaviors.siteHeader = {
  attach(context) {
    const MQ_MAIN_MENU = window.matchMedia(`(min-width: ${ getComputedStyle(document.documentElement).getPropertyValue('--main-menu-mq') })`);
    const HTML = document.documentElement;

    const [siteHeader] = once('site-header', '[data-js="site-header"]', context);
    if (!siteHeader) return;

    const mainMenuGroup = siteHeader.querySelector('.site-header__main-menu-group');
    if (!mainMenuGroup) return;

    // The toggle sits outside the menu group but must stay reachable in the trap.
    // const tabTrap = new TabTrap([menuToggle, mainMenuGroup]);

    // Remove the opacity style.
    mainMenuGroup.style.opacity = null;


    function mqMainMenuOnChange(e) {
      // Desktop
      if (e.matches) {
        showMenu();

        siteHeader.dispatchEvent(new CustomEvent('menu-toggle-close', {
          bubbles: true,
        }));
      }
      // Mobile
      else {
        hideMenu();
      }
    }

    function setSiteHeaderHeight() {
      const headerStyles = getComputedStyle(siteHeader);
      const marginTop = parseFloat(headerStyles.marginTop) || 0;
      const marginBottom = parseFloat(headerStyles.marginBottom) || 0;
      const heightWithMargins = siteHeader.getBoundingClientRect().height + marginTop + marginBottom;

      HTML.style.setProperty('--site-header-height', `${heightWithMargins}px`);
    }

    function showMenu() {
      // blockMainMenu.setAttribute('aria-hidden', 'false');
    }

    function hideMenu() {
      // blockMainMenu.setAttribute('aria-hidden', 'true');
    }

    /**
     * **************************************************
     * Observers
     */

    // Fires after layout on every size change, including the initial one and
    // late changes like web fonts or images loading, so the height never lags.
    new ResizeObserver(setSiteHeaderHeight).observe(siteHeader);

    /**
     * **************************************************
     * Listeners
     */

    MQ_MAIN_MENU.addEventListener("change", mqMainMenuOnChange);

    siteHeader.addEventListener('menu-toggle', (e) => {
      const { expanded } = e.detail;

      if (expanded) {
        showMenu();
      }
      else {
        hideMenu();
      }
    });

    /**
     * **************************************************
     * Initialize
     */

    mqMainMenuOnChange(MQ_MAIN_MENU);
  }
}
