import { useLanguage } from '../i18n/LanguageProvider';

/**
 * Page shown when an event link matches no event, for example after it was deleted.
 * @returns An explanation with a create-event action and policy links.
 */
export default function EventUnavailablePage() {
  const { t } = useLanguage();
  return (
    <main className="event-unavailable-page">
      <section className="event-unavailable-card" aria-labelledby="event-unavailable-title">
        <h1 id="event-unavailable-title">{t('This event could not be found.')}</h1>
        <p>{t('Check the link with your organizer, or create a new event.')}</p>
        <a href="/" className="button primary">
          {t('Create an Event')}
        </a>
        <nav aria-label={t('Legal Information')}>
          <a href="/terms">{t('Terms of Use')}</a>
          <a href="/privacy">{t('Privacy Policy')}</a>
        </nav>
      </section>
    </main>
  );
}
