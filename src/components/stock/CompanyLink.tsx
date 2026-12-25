import { Link } from "react-router-dom";

/** A company named in a filing: a link when this site has a page for it, plain text otherwise. */
export default function CompanyLink({ href, children }: { href: string | null; children: string }) {
  if (!href) return <>{children}</>;
  return <Link to={href} className="underline decoration-border underline-offset-4 hover:text-secondary hover:decoration-secondary">{children}</Link>;
}
