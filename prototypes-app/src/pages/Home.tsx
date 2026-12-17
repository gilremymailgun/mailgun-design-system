import { Page } from '@ds/patterns/Page/Page';
import { accountMenuWithAlerts } from './alerts/accountMenu';
import './Home.css';

interface PrototypeLink {
  href: string;
  title: string;
  description: string;
}

const prototypes: PrototypeLink[] = [
  {
    href: '/dashboard',
    title: 'Mailgun dashboard',
    description: 'Email performance, domain health, and recent sending activity.',
  },
  {
    href: '/dashboard-guess',
    title: 'Mailgun dashboard: guess your score',
    description: 'A dashboard variant that invites users to guess their email health score.',
  },
  {
    href: '/get-started-guide',
    title: 'Get started guide',
    description: 'Onboarding page walking new users through initial account setup.',
  },
  {
    href: '/get-started',
    title: 'Get started: page template',
    description: 'The page template with Get started selected in the navigation.',
  },
  {
    href: '/email-validation',
    title: 'Get started: validate your email list',
    description: 'Onboarding step to validate a list or a single address, with plan validation limits and results.',
  },
  {
    href: '/email-health-score',
    title: 'Optimize: Email health score',
    description: 'Account score, domains to fix first, biggest movers, daily scores and a sortable domain table.',
  },
  {
    href: '/alerts',
    title: 'Alerts',
    description: 'Unified alerts: list, create and edit alerts in a side panel, and manage alert settings.',
  },
  {
    href: '/customizable-dashboard',
    title: 'Dashboard: customize',
    description: 'Customizable dashboard: add, remove and arrange widgets from the widget library, then save your changes.',
  },
];

// Static, self-contained HTML mockups (not wired into the React app/@ds
// components) served as-is from public/ and linked to directly.
const staticPrototypes: PrototypeLink[] = [
  {
    href: 'signup-flow-v1.html',
    title: 'Signup flow (v1)',
    description: 'Full-width pricing: signup, password creation, plan/volume pricing, and credit card, as a static HTML mockup.',
  },
];

export const Home = () => (
  <Page pageHeaderProps={{ title: 'Prototypes' }} headerProps={{ accountMenuSections: accountMenuWithAlerts() }}>
    <ul className="proto-home-list">
      {prototypes.map((p) => (
        <li key={p.href}>
          <a className="proto-home-list__item" href={`${import.meta.env.BASE_URL}#${p.href}`}>
            <span className="proto-home-list__title">{p.title}</span>
            <span className="proto-home-list__description">{p.description}</span>
          </a>
        </li>
      ))}
      {staticPrototypes.map((p) => (
        <li key={p.href}>
          <a className="proto-home-list__item" href={`${import.meta.env.BASE_URL}${p.href}`}>
            <span className="proto-home-list__title">{p.title}</span>
            <span className="proto-home-list__description">{p.description}</span>
          </a>
        </li>
      ))}
    </ul>
  </Page>
);

export default Home;
