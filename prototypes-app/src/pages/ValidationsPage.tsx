import { Page } from '@ds/patterns/Page/Page';

const goTo = (path: string) => {
  window.location.hash = path;
};

// Placeholder for the Validate page (usage, past lists, validate more lists) of the left nav. Intentionally empty for now.
export const ValidationsPage = () => (
  <Page
    navigationProps={{
      defaultActive: 'validate',
      onActiveChange: (id) => {
        if (id !== 'validate') goTo('/');
      },
    }}
    pageHeaderProps={{ title: 'Validate' }}
  />
);

export default ValidationsPage;
