import { defaultAccountMenuSections } from '@ds/components/AccountMenu/AccountMenu';
import type { AccountMenuSection } from '@ds/components/AccountMenu/AccountMenu';

/** Account menu with "Alerts" added to Account Settings, right after User Management. */
export const accountMenuWithAlerts = (): AccountMenuSection[] =>
  defaultAccountMenuSections.map((section) => {
    if (section.title !== 'Account Settings') return section;
    const items = section.items.flatMap((item) =>
      item.label === 'User Management'
        ? [item, { label: 'Alerts', onClick: () => { window.location.hash = '/alerts'; } }]
        : [item],
    );
    return { ...section, items };
  });
