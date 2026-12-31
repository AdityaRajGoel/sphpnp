import { Link } from "react-router-dom";
import { Network } from "lucide-react";
import { stepPath } from "@/lib/connections";

/** From a share's page to everything our records link it to. The name sits apart so the two halves translate. */
export default function ConnectionsLink({ symbol, name, className = "" }: { symbol: string; name: string; className?: string }) {
  return (
    <p className={`text-sm ${className}`}>
      <Link to={stepPath(symbol, [])} className="link-arrow inline-flex min-h-11 flex-wrap items-center gap-x-1 font-medium text-secondary">
        <Network className="h-4 w-4 shrink-0" aria-hidden />
        <span>See who</span> <span translate="no">{name}</span> <span>is linked to</span>
      </Link>
    </p>
  );
}
