/** Render a page the way the app does: inside the site layout and the language provider. */
import type { ReactNode } from 'react';
import { render } from 'vitest-browser-react';
import { LanguageProvider, type Language } from '../i18n/LanguageProvider';
import SiteLayout from '../components/SiteLayout/SiteLayout';

export function renderPage(
  ui: ReactNode,
  { language = 'en', eventPage = false }: { language?: Language; eventPage?: boolean } = {},
) {
  return render(
    <LanguageProvider initialLanguage={language}>
      <SiteLayout showNewEvent={eventPage} showEventExpiry>
        {ui}
      </SiteLayout>
    </LanguageProvider>,
  );
}
