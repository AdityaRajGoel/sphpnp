import { BadgeCheck, Info } from "lucide-react";
import { AP_DISCLOSURE, BRAND, apDisclosureReady } from "@/config/brand";

/**
 * Who Rajat Finance acts for. An Authorised Person must name its stockbroker and show
 * its AP registration wherever it invites someone to open an account, so this sits in
 * the footer and on every account-opening page. Plain text: no broker logo or link.
 */
const ApDisclosure = ({ tone = "dark" }: { tone?: "dark" | "light" }) => {
  const muted = tone === "dark" ? "text-primary-foreground/75" : "text-muted-foreground";
  const strong = tone === "dark" ? "text-primary-foreground" : "text-foreground";
  const chip =
    tone === "dark"
      ? "border-primary-foreground/15 bg-primary-foreground/5 text-primary-foreground/85"
      : "border-border bg-muted/50 text-foreground";

  if (!apDisclosureReady) {
    return (
      <p className={`flex items-start gap-2 text-xs leading-relaxed ${muted}`}>
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          {BRAND.name} is an Authorised Person of a SEBI-registered stockbroker. The broker's name and our AP
          registration numbers will be published here before account opening resumes.
        </span>
      </p>
    );
  }

  return (
    <div className={`text-xs leading-relaxed ${muted}`}>
      <p>
        <strong className={strong}>{BRAND.legalName}</strong> is an Authorised Person (AP) of{" "}
        <strong className={strong}>{AP_DISCLOSURE.brokerName}</strong>
        {AP_DISCLOSURE.brokerSebiRegistration ? <> (SEBI Reg. No. {AP_DISCLOSURE.brokerSebiRegistration}).</> : AP_DISCLOSURE.brokerName?.endsWith(".") ? null : "."}{" "}
        Trading and demat accounts are opened with, and held by, the stockbroker.
      </p>
      {AP_DISCLOSURE.apRegistrations.length > 0 && (
      <ul className="mt-2 flex flex-wrap gap-2" aria-label="Authorised Person registrations">
        {AP_DISCLOSURE.apRegistrations.map((r) => (
          <li key={r.number} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium ${chip}`}>
            <BadgeCheck className="h-3 w-3 text-secondary" aria-hidden />
            {r.label} {r.number}
          </li>
        ))}
      </ul>
      )}
    </div>
  );
};

export default ApDisclosure;
