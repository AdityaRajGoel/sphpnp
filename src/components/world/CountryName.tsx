import { Link } from "react-router-dom";
import { countryHref } from "@/lib/market-reports";

/** A country as its source spells it, linked to our page about it where there is one. */
export default function CountryName({ name }: { name: string }) {
  const href = countryHref(name);
  return href ? <Link to={href} className="underline-offset-4 hover:text-secondary hover:underline">{name}</Link> : <>{name}</>;
}
