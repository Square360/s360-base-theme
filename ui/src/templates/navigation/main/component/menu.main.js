import "./menu.main.scss";
import { trackInputMode } from 'utils/InputMode';

Drupal.behaviors.menuMain = {
  attach(context) {
    // The submenu <details> that was last hovered or clicked.
    let activeDetailsElement;
    // The pending close timer started when the mouse leaves a submenu.
    let mouseTimeout;

    // Desktop is wider than --main-menu-mq (same breakpoint as the SCSS). Hover
    // only drives the menu on desktop; on mobile only tap/click does, via the
    // <details> element's native toggle.
    const mqDesktop = window.matchMedia(`(width > ${ getComputedStyle(document.documentElement).getPropertyValue('--main-menu-mq').trim() })`);

    const [mainMenu] = once('main-menu', '[data-js="main-menu"]', context);
    if (!mainMenu) return;

    const allDetails = mainMenu.querySelectorAll('details');
    if (!allDetails.length) return;

    const level0Links = mainMenu.querySelectorAll('.menu--level-0 > li > a');

    // Track whether the user is on a keyboard or a mouse. On desktop the CSS
    // only shows the cloned summary link for keyboard users, since mouse users
    // can click the summary link itself. Keys set it before the menu opens, so
    // the link is already there and doesn't pop in.
    trackInputMode(mainMenu);

    // Hovering a top level link that has no submenu closes any open submenu.
    level0Links.forEach((link) => {
      link.addEventListener('mouseover', () => {
        if (!mqDesktop.matches) return;

        closeActiveDetails(activeDetailsElement);
        clearTimeout(mouseTimeout);
      })
    });

    // Set up each submenu (<details>).
    allDetails.forEach((targetDetail) => {
      let summary = targetDetail.querySelector('summary');
      let summaryLink = summary ? summary.querySelector('a') : null;
      let submenu = targetDetail.querySelector('ul.menu--submenu');

      if (!summary || !submenu) {
        return;
      }

      // Summaries without a link only need the toggle/hover behavior below.
      if (summaryLink) {
        // On mobile the summary link is not clickable (pointer-events: none, in
        // the SCSS) because tapping the summary toggles the menu, so copy it into
        // the submenu as its first item. On desktop the link is clickable.
        let newMenuItem = document.createElement('li');
        newMenuItem.classList.add('menu__item', 'menu__item--clone');
        newMenuItem.appendChild(summaryLink.cloneNode(true));
        submenu.prepend(newMenuItem);

        // The summary is the single tab stop (Enter/Space toggles it). The inner
        // link is skipped, otherwise Enter on it would navigate instead of
        // toggling; the clone above is the link users tab to, at every size.
        summaryLink.setAttribute('tabindex', '-1');
      }

      // Keyboard: close when focus moves out of the details (tabbing away).
      // relatedTarget is null when focus leaves the window, so that closes too.
      // Skipped for mouse/touch: pressing another summary moves focus on
      // mousedown, and closing this one then shifts the layout so the click
      // misses the summary that was pressed.
      targetDetail.addEventListener('focusout', (evt) => {
        if (mainMenu.getAttribute('data-input') !== 'keyboard') return;

        if (!targetDetail.contains(evt.relatedTarget)) {
          targetDetail.removeAttribute('open');
        }
      });

      // Keyboard: Escape closes and returns focus to the summary.
      targetDetail.addEventListener('keydown', (evt) => {
        if (evt.key !== 'Escape' || !targetDetail.open) return;

        targetDetail.removeAttribute('open');
        summary.focus();
      });

      // Desktop: open on hover, closing the others.
      targetDetail.addEventListener('mouseover', () => {
        if (!mqDesktop.matches) return;

        console.log('first');

        activeDetailsElement = targetDetail;
        activeDetailsElement.setAttribute('open', true);

        clearTimeout(mouseTimeout);
        closeEveryDetails(targetDetail);
      });

      // Desktop: close shortly after the mouse leaves, so moving between the
      // summary and its submenu doesn't flicker.
      targetDetail.addEventListener('mouseleave', () => {
        if (!mqDesktop.matches) return;

        mouseTimeout = setTimeout(() => {
          closeActiveDetails();
        }, 500);
      });

      // Any size: opening one submenu closes the others. On mobile the
      // open/close of this one is the native <details> toggle.
      targetDetail.addEventListener('click', (evt) => {
        // Desktop mouse: hover already opened it, so a click must never close
        // it. Clicks on the summary link are left alone so the link is followed.
        // evt.detail is 0 for keyboard activation, which still toggles.
        if (mqDesktop.matches && evt.detail > 0 && summary.contains(evt.target) && !evt.target.closest('a[href]')) {
          evt.preventDefault();
        }

        activeDetailsElement = targetDetail;

        closeEveryDetails(targetDetail);
      });
    });

    // Close anything left open from mobile when moving up to desktop.
    mqDesktop.addEventListener('change', (e) => {
      if (!e.matches) return;

      clearTimeout(mouseTimeout);
      closeEveryDetails();
      activeDetailsElement = null;
    });

    /**
     * Closes every <details> except the one passed in (or all when omitted).
     */
    function closeEveryDetails(targetDetail) {
      allDetails.forEach((detail) => {
        if (detail !== targetDetail) {
          detail.removeAttribute('open');
        }
      });
    }

    /**
     * Closes the active details element and removes the key down listener.
     */
    function closeActiveDetails() {
      // document.removeEventListener('keydown', handleKeyDown);

      if (activeDetailsElement) {
        activeDetailsElement.removeAttribute('open');
      }
    }
  }
}
