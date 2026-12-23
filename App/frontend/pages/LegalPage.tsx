/** Terms of Use and Privacy Policy page, including both documents' text in English and Chinese. */
import { useLanguage, type Language } from '../i18n/LanguageProvider';
import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import EventLimits from '../components/EventLimits';
import { OPERATOR } from '../components/SiteLayout/Copyright';

const LEGAL = {
  country: 'United States',
  email: 'j4ouyang@ucsd.edu',
  updated: '2026-11-29',
} as const;
/** Identifies which legal document the page should display. */
export type LegalKind = 'terms' | 'privacy';
/** A legal document section with a heading and ordered paragraphs. */
type Section = { title: string; paragraphs: string[] };
/** Localized legal content used by the terms and privacy pages. */
type LegalDocument = { title: string; summary: string; sections: Section[] };

/**
 * Legal-text rendering component that inserts live retention wording and
 * contact links.
 * @returns A paragraph with retention placeholders resolved and email
 * addresses linked.
 */
function Paragraph({ text }: { text: string }) {
  return (
    <p>
      {text.split('{retention}').map(
        /**
         * @returns A legal-text fragment preceded by the live retention
         * duration where required.
         */
        (part, index) => (
          <React.Fragment key={index}>
            {index > 0 && <EventLimits variant="duration" />}
            {part.split(LEGAL.email).map(
              /**
               * @returns A text fragment with a linked contact address
               * inserted between email-separated parts.
               */
              (text, emailIndex) => (
                <React.Fragment key={emailIndex}>
                  {emailIndex > 0 && <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>}
                  {text}
                </React.Fragment>
              ),
            )}
          </React.Fragment>
        ),
      )}
    </p>
  );
}

/**
 * Localized terms/privacy page component with section navigation.
 * @returns The chosen legal document, its contents links, and navigation to
 * the other policy.
 */
export default function LegalPage({ kind }: { kind: LegalKind }) {
  const { t, locale, language } = useLanguage();
  const document = legalDocuments[language][kind];
  const otherKind = kind === 'terms' ? 'privacy' : 'terms';
  return (
    <main className="legal-page">
      <a className="text-button legal-back" href="/">
        <ArrowLeft size={16} />
        {t('Back to Whenkin')}
      </a>
      <article className="legal-card" aria-labelledby="legal-title">
        <header className="legal-heading">
          <h1 id="legal-title">{document.title}</h1>
          <p className="legal-summary">{document.summary}</p>
          <div className="legal-meta">
            <span>{OPERATOR}</span>
            <span>
              {t('Effective Date')}:{' '}
              <time dateTime={LEGAL.updated}>
                {new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
                  new Date(`${LEGAL.updated}T00:00:00Z`),
                )}
              </time>
            </span>
          </div>
        </header>
        <details className="legal-contents">
          <summary>{t('On This Page')}</summary>
          <ol>
            {document.sections.map(
              /**
               * @returns A contents-list link to the corresponding legal
               * section.
               */
              (section, index) => (
                <li key={section.title}>
                  <a href={`#${kind}-${index + 1}`}>{section.title}</a>
                </li>
              ),
            )}
          </ol>
        </details>
        <div className="legal-body">
          {document.sections.map(
            /**
             * @returns A legal section with its heading and rendered
             * paragraphs.
             */
            (section, index) => (
              <section
                id={`${kind}-${index + 1}`}
                key={section.title}
                aria-labelledby={`${kind}-heading-${index + 1}`}
              >
                <h2 id={`${kind}-heading-${index + 1}`}>{section.title}</h2>
                {section.paragraphs.map(
                  /**
                   * @returns One legal paragraph with shared retention and
                   * email-link rendering.
                   */
                  (text) => (
                    <Paragraph text={text} key={text} />
                  ),
                )}
              </section>
            ),
          )}
        </div>
        {kind === 'privacy' && (
          <section className="legal-provider-links" aria-labelledby="providers-title">
            <h2 id="providers-title">{t('Provider Information')}</h2>
            <a href="https://openai.com/policies/privacy-policy/">OpenAI</a>
            <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare</a>
            <a href="https://neon.com/privacy-policy">Neon</a>
          </section>
        )}
        <a className="text-button legal-other" href={`/${otherKind}`}>
          {legalDocuments[language][otherKind].title}
          <ArrowRight size={16} />
        </a>
      </article>
    </main>
  );
}

const enLegalDocuments: Record<LegalKind, LegalDocument> = {
  terms: {
    title: 'Terms of Use',
    summary: 'By creating an event or submitting a response, you agree to these terms.',
    sections: [
      {
        title: 'Using Whenkin',
        paragraphs: [
          'Whenkin is operated by UCSD CSSA in the United States. You must be at least ' +
            '13, meet any higher local minimum age, and have parental permission if ' +
            'you are not legally an adult.',
          'Share only information you have the right to share. A display name is enough; ' +
            'do not include sensitive information. Do not impersonate others, alter their ' +
            'responses without permission, harass, spam, collect data without authorization, ' +
            'or disrupt the service. We may restrict abuse or remove unlawful content.',
          'You keep your content rights and allow us and our providers to store, display, ' +
            'and process it to run Whenkin, provide support, and meet legal obligations.',
        ],
      },
      {
        title: 'Shared Links',
        paragraphs: [
          'Anyone with an event link can view its details, names, time zones, and ' +
            'availability, and edit or delete any response. This includes existing events. ' +
            'Share links only with people you trust.',
        ],
      },
      {
        title: 'Scheduling and Service Limits',
        paragraphs: [
          'Shared times reflect saved responses, not guaranteed attendance. Confirm dates, ' +
            'time zones, and the final plan with your group.',
          'Whenkin is currently free. Features may change, and outages or data loss may ' +
            'occur. Keep important arrangements elsewhere. Where law permits, we provide ' +
            'the service as available, without guarantees of uninterrupted or error-free ' +
            'operation. Do not use it for emergencies.',
        ],
      },
      {
        title: 'Your Legal Rights',
        paragraphs: [
          'These terms do not limit rights or liability protected by law. Where law ' +
            'permits, UCSD CSSA is not liable for indirect or consequential losses. ' +
            'There is no mandatory arbitration or waiver of statutory consumer rights.',
        ],
      },
      {
        title: 'Privacy, Updates, and Contact',
        paragraphs: [
          'See our Privacy Policy for how we handle information. For questions or data ' +
            'requests, contact j4ouyang@ucsd.edu.',
          'Updated terms show a new effective date and apply going forward. We give ' +
            'additional notice or seek agreement where law requires.',
        ],
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    summary: 'What we collect, how we use it, and your choices.',
    sections: [
      {
        title: 'Information We Collect',
        paragraphs: [
          'We store event details, time zones, response names and availability, identifiers, ' +
            'and update records. Older events may retain creator names and unused credential ' +
            'hashes. No account, legal name, email, or payment details are required.',
          'We detect your time zone, not GPS location. Providers receive IP addresses, ' +
            'browser headers, URLs, and request times, and may keep operational and ' +
            'security logs. Emails to us include your address and message.',
          'Browser storage remembers your language, not responses or drafts. ' +
            'Clearing it does not delete server data. We add no advertising or third-party ' +
            'analytics trackers; providers may use security tools.',
        ],
      },
      {
        title: 'How We Use Information',
        paragraphs: [
          'We use data to run Whenkin, calculate shared times, prevent abuse, and answer ' +
            'requests. Administrators may analyze event topics and availability patterns ' +
            'to improve the service. Shared-time calculations do not send data to AI models.',
          'Where required, legal bases are the requested service, legitimate interests in ' +
            'operating and protecting it, or legal obligations. We do not sell or rent ' +
            'personal information or share it for behavioral advertising.',
        ],
      },
      {
        title: 'Who Can Access Data',
        paragraphs: [
          'Anyone with an event link can view its details and all responses, and edit or ' +
            'delete any response. This includes existing events; there are no private ' +
            'editing links.',
          'Authorized administrators and providers may access data for operations, security, ' +
            'support, or legal obligations. Hosting uses Cloudflare Workers or ChatGPT Sites; ' +
            'Neon PostgreSQL ' +
            'stores its data. Providers may process data in the United States or other ' +
            'countries with different privacy rules.',
        ],
      },
      {
        title: 'Retention and Security',
        paragraphs: [
          'Links expire {retention} after creation. Administrators manually delete events ' +
            'at least {retention} old and their responses and availability. Expired data ' +
            'may remain until cleanup runs. Contact us for earlier deletion.',
          'Support and security records are kept as needed for those purposes or by law. ' +
            'Provider backups and logs follow their rules. We use HTTPS, input checks, ' +
            'and abuse limits; links still allow shared editing.',
        ],
      },
      {
        title: 'Your Choices and Rights',
        paragraphs: [
          'Use Responders to view, edit, or delete responses. For other data requests, ' +
            'including event deletion, email j4ouyang@ucsd.edu with the event link. ' +
            'We may verify your connection to the data.',
          'Depending on applicable law, you may access, correct, delete, or obtain a copy ' +
            'of your data, restrict or object to processing, or complain to a privacy ' +
            'regulator. We handle requests under applicable law.',
        ],
      },
      {
        title: 'Contact and Policy Updates',
        paragraphs: [
          'UCSD CSSA, United States, operates Whenkin. For privacy questions or removal of ' +
            'children’s data, email j4ouyang@ucsd.edu. Whenkin is not directed to children ' +
            'under 13. This policy does not cover linked websites.',
          'Updates show a new effective date, with additional notice where required. ' +
            'They do not retroactively permit incompatible uses of previously collected data.',
        ],
      },
    ],
  },
};

const zhLegalDocuments: Record<LegalKind, LegalDocument> = {
  terms: {
    title: '使用条款',
    summary: '创建活动或提交回复，即表示你同意以下条款。',
    sections: [
      {
        title: '使用 Whenkin',
        paragraphs: [
          'Whenkin 由位于美国的 UCSD CSSA 运营。你须年满 13 岁，满足所在地更高的最低年龄要求；未成年时须取得父母或监护人许可。',
          '只分享你有权分享的信息，使用显示名称即可，请勿填写敏感信息。不要冒充他人、擅改他人回复、骚扰、发送垃圾信息、未经授权收集数据或干扰服务。我们可限制滥用行为或移除违法内容。',
          '你保留内容的权利，并允许我们及服务提供商为运营 Whenkin、提供支持和履行法律义务存储、展示和处理内容。',
        ],
      },
      {
        title: '共享链接',
        paragraphs: [
          '任何持有活动链接的人都能查看活动详情、名称、时区和空闲时间，也能修改或删除任意回复，包括已有活动的回复。请只向信任的人分享链接。',
        ],
      },
      {
        title: '安排时间和服务限制',
        paragraphs: [
          '共同时间仅反映已保存的回复，不保证实际出席。请与群组确认日期、时区和最终安排。',
          'Whenkin 目前免费。功能可能变化，也可能中断或丢失数据，请另行保存重要安排。在法律允许的范围内，服务按可用状态提供，不保证持续可用或完全无误。请勿用于紧急情况。',
        ],
      },
      {
        title: '你的法律权利',
        paragraphs: [
          '本条款不限制法律保护的权利或不能排除的责任。在法律允许的范围内，UCSD CSSA 不承担间接或后果性损失。本条款不要求强制仲裁，也不放弃你的法定消费者权利。',
        ],
      },
      {
        title: '隐私、更新和联系',
        paragraphs: [
          '信息处理方式请见隐私政策。如有疑问或数据请求，请联系 j4ouyang@ucsd.edu。',
          '条款更新时会标注新的生效日期，并仅适用于之后的使用。法律要求时，我们会另行通知或征求同意。',
        ],
      },
    ],
  },
  privacy: {
    title: '隐私政策',
    summary: '我们收集什么、如何使用，以及你有哪些选择。',
    sections: [
      {
        title: '我们收集的信息',
        paragraphs: [
          '我们保存活动详情、时区、回复者名称及空闲时间、标识符和更新记录。旧活动可能保留创建者名称和已停用的验证信息。使用网站无需账户、法定姓名、邮箱或付款信息。',
          '我们检测时区，不获取 GPS 位置。提供商会接收 IP 地址、浏览器请求头、网址和请求时间，可能保留运营和安全日志。你发邮件时，我们会收到邮箱地址和邮件内容。',
          '浏览器存储记住语言，不保存回复或草稿；清除它不会删除服务器数据。我们不添加广告或第三方分析跟踪器，提供商可能使用安全工具。',
        ],
      },
      {
        title: '信息用途',
        paragraphs: [
          '我们用数据运行网站、计算共同时间、防止滥用和处理请求。管理员可分析活动主题和空闲时间规律来改进服务。计算共同时间不会将数据发送给 AI 模型。',
          '需要法律依据时，我们根据提供所请求的服务、运营和保护服务的合法利益，或法律义务处理信息。我们不出售或出租个人信息，也不为跨网站定向广告分享信息。',
        ],
      },
      {
        title: '谁能访问数据',
        paragraphs: [
          '任何持有活动链接的人都能查看活动详情和全部回复，并修改或删除任意回复。此规则同样适用于已有活动；网站不提供私人编辑链接。',
          '获授权的管理员和提供商可为运营、安全、支持或法律义务访问数据。网站由 Cloudflare Workers 或 ChatGPT Sites 托管，' +
            'Neon PostgreSQL ' +
            '保存数据。提供商可能在美国或隐私规则不同的其他国家处理数据。',
        ],
      },
      {
        title: '保留期限和安全',
        paragraphs: [
          '链接在创建 {retention} 后失效。管理员手动删除创建满 {retention} 的活动及其回复和空闲时间；过期数据可能保留至清理执行时。如需提前删除，请联系我们。',
          '支持和安全记录按相关用途或法律要求保留；提供商的备份和日志遵循其规则。我们使用 HTTPS、输入检查和防滥用限制；活动链接仍允许共享编辑。',
        ],
      },
      {
        title: '你的选择和权利',
        paragraphs: [
          '通过“回复者”可查看、修改或删除回复。如需删除活动或提出其他数据请求，请附上活动链接，发至 j4ouyang@ucsd.edu。我们可能核实你与数据的关系。',
          '根据适用法律，你可能有权访问、更正、删除或获取数据副本、限制或反对处理，以及向隐私监管机构投诉。我们将依法处理请求。',
        ],
      },
      {
        title: '联系和政策更新',
        paragraphs: [
          'Whenkin 由位于美国的 UCSD CSSA 运营。如有隐私问题或需移除儿童提交的数据，请联系 j4ouyang@ucsd.edu。网站不面向 ' +
            '13 岁以下儿童。本政策不适用于本站链接的其他网站。',
          '政策更新时会标注新的生效日期，并按法律要求另行通知。更新不会追溯允许将既有数据用于与原先承诺不相容的用途。',
        ],
      },
    ],
  },
};

export const legalDocuments: Record<Language, Record<LegalKind, LegalDocument>> = {
  en: enLegalDocuments,
  zh: zhLegalDocuments,
};
