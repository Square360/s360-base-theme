import './paragraph.in-this-section.scss';

import { Collapsible } from 'utils/Collapsible';

Drupal.behaviors.paragraphInThisSection = {
  attach(context) {
    const MQ_1024 = window.matchMedia('(min-width: 1024px)');

    const IN_THIS_SECTION = once('in-this-section', '[data-js="paragraph-in-this-section"]', context);
    if (!IN_THIS_SECTION.length) return;

    IN_THIS_SECTION.forEach(details => {
      new Collapsible(details, '.in-this-section__summary', '.in-this-section__content');
    });

    // **************************************************
    // RESPONSIVE

    function mq1024OnChange(e) {
      IN_THIS_SECTION.forEach(InThisSection => {
        InThisSection.removeAttribute('open');

        // Desktop
        if (e.matches) {
          InThisSection.setAttribute('open', true);
        }
      });
    }

    MQ_1024.addEventListener('change', mq1024OnChange);
    mq1024OnChange(MQ_1024);
  },
};
