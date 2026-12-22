import { useLanguage } from '../i18n/LanguageProvider';
import type { ReactNode } from 'react';
import SiteHeader from './SiteHeader';
import { HeaderActionsProvider } from './HeaderActions';
import { BRAND } from '../brand';
import { LEGAL } from '../content/legal';
import EventLimits from './EventLimits';
import RetentionPolicyProvider from './RetentionPolicyProvider';
import './site-layout.css';

/**
 * Shared page-layout component with navigation, policy links, and retention
 * context.
 * @returns The header, supplied page content, and footer inside the
 * retention-policy provider.
 */
export default function SiteLayout({
  children,
  showNewEvent = false,
  showFooterTagline = true,
  showEventExpiry = showNewEvent,
}: {
  children: ReactNode;
  showNewEvent?: boolean;
  showFooterTagline?: boolean;
  showEventExpiry?: boolean;
}) {
  return (
    <RetentionPolicyProvider>
      <HeaderActionsProvider>
        <SiteHeader showNewEvent={showNewEvent} />
        {children}
        <Footer showEventExpiry={showEventExpiry} showTagline={showFooterTagline} />
      </HeaderActionsProvider>
    </RetentionPolicyProvider>
  );
}

/**
 * Site-footer component with expiry or tagline text, policy links and copyright.
 * @returns The footer row.
 */
function Footer({
  showEventExpiry,
  showTagline,
}: {
  showEventExpiry: boolean;
  showTagline: boolean;
}) {
  const { t } = useLanguage();

  return (
    <footer className="site-footer">
      {showEventExpiry ? (
        <EventLimits className="footer-expiry" />
      ) : showTagline ? (
        <span className="footer-tagline">{t(BRAND.tagline)}</span>
      ) : null}
      <nav aria-label={t('Footer links')}>
        <span className="footer-policy-links">
          <a href="/terms">{t('Terms of Use')}</a>
          <a href="/privacy">{t('Privacy Policy')}</a>
        </span>
      </nav>
      <span className="footer-copyright">
        © {new Date().getFullYear()} {LEGAL.operator}
        <span className="footer-dot" aria-hidden="true" />
      </span>
    </footer>
  );
}
