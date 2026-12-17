import { useEffect, useRef, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Page } from '@ds/patterns/Page/Page';
import { Banner } from '@ds/components/Banner/Banner';
import type { BannerType } from '@ds/components/Banner/Banner';
import '@ds/components/Banner/Banner.css';
import './get-started.css';
import './email-validation.css';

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
    window.EmailValidationBanner = (type, title, text) =>
      renderToStaticMarkup(<Banner type={type} title={title}>{text}</Banner>);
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
