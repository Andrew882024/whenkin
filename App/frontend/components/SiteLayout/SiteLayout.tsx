import { useLanguage } from '../../i18n/LanguageProvider';
import type { ReactNode } from 'react';
import SiteHeader from './SiteHeader';
import { HeaderActionsProvider } from '../HeaderActions';
import { BRAND } from '../../brand';
import Copyright from './Copyright';

/**
 * Shared page-layout component with navigation and policy links.
 * @returns The header, supplied page content, and footer.
 */
export default function SiteLayout({
  children,
  showNewEvent = false,
  showFooterTagline = true,
}: {
  children: ReactNode;
  showNewEvent?: boolean;
  showFooterTagline?: boolean;
}) {
  return (
    <HeaderActionsProvider>
      <SiteHeader showNewEvent={showNewEvent} />
      {children}
      <Footer showTagline={showFooterTagline} />
    </HeaderActionsProvider>
  );
}

/**
 * Site-footer component with an optional tagline, policy links and copyright.
 * @returns The footer row.
 */
function Footer({ showTagline }: { showTagline: boolean }) {
  const { t } = useLanguage();

  return (
    <footer className="site-footer">
      {showTagline && <span className="footer-tagline">{t(BRAND.tagline)}</span>}
      <nav aria-label={t('Footer links')}>
        <span className="footer-policy-links">
          <a href="/terms">{t('Terms of Use')}</a>
          <a href="/privacy">{t('Privacy Policy')}</a>
        </span>
      </nav>
      <Copyright />
    </footer>
  );
}
