import { useEffect, useRef, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Page } from '@ds/patterns/Page/Page';
import { Banner } from '@ds/components/Banner/Banner';
import type { BannerType } from '@ds/components/Banner/Banner';
import '@ds/components/Banner/Banner.css';
import './get-started.css';
import './email-validation.css';

// Status icons for the single-address result (supplied SVGs, 16px, filled).
const STATUS_ICONS: Partial<Record<BannerType, string>> = {
  success:
    '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M8 16C10.1217 16 12.1566 15.1571 13.6569 13.6569C15.1571 12.1566 16 10.1217 16 8C16 5.87827 15.1571 3.84344 13.6569 2.34315C12.1566 0.842855 10.1217 0 8 0C5.87827 0 3.84344 0.842855 2.34315 2.34315C0.842855 3.84344 0 5.87827 0 8C0 10.1217 0.842855 12.1566 2.34315 13.6569C3.84344 15.1571 5.87827 16 8 16ZM11.5307 6.53067L7.53067 10.5307C7.23067 10.8307 6.76133 10.8307 6.47067 10.5307L4.47067 8.53067C4.3426 8.38769 4.27417 8.20108 4.27944 8.0092C4.28472 7.81732 4.36329 7.63475 4.49902 7.49902C4.63475 7.36329 4.81732 7.28472 5.0092 7.27944C5.20108 7.27417 5.38769 7.3426 5.53067 7.47067L7 8.94L10.4707 5.47067C10.7707 5.17067 11.2413 5.17067 11.5307 5.47067C11.82 5.77067 11.8307 6.24133 11.5307 6.53067Z" fill="#23613C"/></svg>',
  error:
    '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M8 16C10.1217 16 12.1566 15.1571 13.6569 13.6569C15.1571 12.1566 16 10.1217 16 8C16 5.87827 15.1571 3.84344 13.6569 2.34315C12.1566 0.842855 10.1217 0 8 0C5.87827 0 3.84344 0.842855 2.34315 2.34315C0.842855 3.84344 0 5.87827 0 8C0 10.1217 0.842855 12.1566 2.34315 13.6569C3.84344 15.1571 5.87827 16 8 16ZM11.7067 4.29333C11.8939 4.48083 11.9991 4.735 11.9991 5C11.9991 5.265 11.8939 5.51917 11.7067 5.70667L9.41333 8L11.7067 10.2933C11.8833 10.4829 11.9795 10.7336 11.9749 10.9927C11.9703 11.2518 11.8654 11.4989 11.6822 11.6822C11.4989 11.8654 11.2518 11.9703 10.9927 11.9749C10.7336 11.9795 10.4829 11.8833 10.2933 11.7067L8 9.41333L5.70667 11.7067C5.5171 11.8833 5.26637 11.9795 5.0073 11.9749C4.74824 11.9703 4.50106 11.8654 4.31784 11.6822C4.13462 11.4989 4.02967 11.2518 4.0251 10.9927C4.02053 10.7336 4.11669 10.4829 4.29333 10.2933L6.58667 8L4.29333 5.70667C4.11669 5.5171 4.02053 5.26637 4.0251 5.0073C4.02967 4.74824 4.13462 4.50106 4.31784 4.31784C4.50106 4.13462 4.74824 4.02967 5.0073 4.0251C5.26637 4.02053 5.5171 4.11669 5.70667 4.29333L8 6.58667L10.2933 4.29333C10.4808 4.10607 10.735 4.00088 11 4.00088C11.265 4.00088 11.5192 4.10607 11.7067 4.29333Z" fill-rule="evenodd" clip-rule="evenodd" fill="#993138"/></svg>',
  warning:
    '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M8 16C10.1217 16 12.1566 15.1571 13.6569 13.6569C15.1571 12.1566 16 10.1217 16 8C16 5.87827 15.1571 3.84344 13.6569 2.34315C12.1566 0.842855 10.1217 0 8 0C5.87827 0 3.84344 0.842855 2.34315 2.34315C0.842855 3.84344 0 5.87827 0 8C0 10.1217 0.842855 12.1566 2.34315 13.6569C3.84344 15.1571 5.87827 16 8 16ZM8 4C8.42667 4 8.74667 4.33333 8.74667 4.74667V8.25333C8.74667 8.45136 8.668 8.64128 8.52797 8.78131C8.38795 8.92133 8.19803 9 8 9C7.80197 9 7.61205 8.92133 7.47203 8.78131C7.332 8.64128 7.25333 8.45136 7.25333 8.25333V4.76C7.25333 4.34667 7.58667 4.01333 8 4.01333M7 11.0133C7 10.7481 7.10536 10.4938 7.29289 10.3062C7.48043 10.1187 7.73478 10.0133 8 10.0133C8.26522 10.0133 8.51957 10.1187 8.70711 10.3062C8.89464 10.4938 9 10.7481 9 11.0133C9 11.2786 8.89464 11.5329 8.70711 11.7204C8.51957 11.908 8.26522 12.0133 8 12.0133C7.73478 12.0133 7.48043 11.908 7.29289 11.7204C7.10536 11.5329 7 11.2786 7 11.0133Z" fill="#8F3D1F"/></svg>',
};

declare global {
  interface Window {
    EmailValidation?: {
      mount: (target: HTMLElement) => void;
    };
    EmailValidationTemplateUrl?: string;
    EmailValidationBanner?: (type: BannerType, title: string, text: string) => string;
  }
}

// Mounts the "Validate your email list" guide step (email-validation.js) inside the
// design-system Page shell, the same pattern as GetStartedPage. Validation is simulated.
export const EmailValidationPage = () => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let isMounted = true;
    window.EmailValidationTemplateUrl = `${import.meta.env.BASE_URL}mailgun-validation-template.csv`;
    // The step is plain JS, so hand it the real design-system Banner as markup.
    window.EmailValidationBanner = (type, title, text) => {
      const html = renderToStaticMarkup(<Banner type={type} title={title}><span dangerouslySetInnerHTML={{ __html: text }} /></Banner>);
      const icon = STATUS_ICONS[type];
      // Swap the default icon for the supplied status icon.
      return icon
        ? html.replace(/(<span class="mg-banner__icon">)[\s\S]*?(<\/span>)(?=<div class="mg-banner__content">)/, `$1${icon}$2`)
        : html;
    };
    const script = document.createElement('script');
    script.src = new URL('./email-validation.js', import.meta.url).href;
    script.onload = () => {
      if (!isMounted) return;
      if (!window.EmailValidation) {
        setError('The email validation step could not be initialized.');
        return;
      }
      try {
        window.EmailValidation.mount(host);
      } catch (mountError) {
        setError(mountError instanceof Error ? mountError.message : String(mountError));
      }
    };
    script.onerror = () => {
      if (isMounted) setError('The email validation step failed to load.');
    };
    document.body.append(script);

    return () => {
      isMounted = false;
      script.remove();
      host.replaceChildren();
    };
  }, []);

  return (
    <Page
      navigationProps={{
        defaultActive: 'get-started',
        onActiveChange: (id) => {
          if (id === 'validate') window.location.hash = '/validations';
        },
      }}
      pageHeaderProps={{ title: '', className: 'get-started-page-header' }}
    >
      <div ref={hostRef} />
      {error && <p role="alert">{error}</p>}
    </Page>
  );
};

export default EmailValidationPage;
