/** The organization that operates Whenkin, shown in the footer and on the legal pages. */
export const OPERATOR = 'UCSD CSSA';

/**
 * Footer copyright line with the current year and the operator's name.
 * @returns The copyright text followed by a small decorative dot.
 */
export default function Copyright() {
  return (
    <span className="footer-copyright">
      © {new Date().getFullYear()} {OPERATOR}
      <span className="footer-dot" aria-hidden="true" />
    </span>
  );
}
