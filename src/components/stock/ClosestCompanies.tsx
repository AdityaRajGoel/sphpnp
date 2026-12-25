import { motion } from "motion/react";
import PeerFiguresTable from "@/components/stock/PeerFiguresTable";
import SectionHeader from "@/components/ui/section-header";
import type { BusinessPeers } from "@/lib/business-peers";
import { revealSection } from "@/lib/motion";

/** Companies in the same line of business, a finer cut than the sector: tyre makers, not all auto parts. */
export default function ClosestCompanies({ peers, symbol }: { peers: BusinessPeers | null; symbol: string }) {
  if (!peers) return null;
  return (
    <motion.section {...revealSection} aria-labelledby="closest-heading">
      <SectionHeader compact id="closest-heading" title={`Listed companies in ${peers.business}`} className="mb-4"
        description={peers.rank ? `${symbol} is number ${peers.rank} of ${peers.total} by market value in this line of business.` : `${peers.total} listed companies in this line of business.`} />
      <PeerFiguresTable rows={peers.rows} self={symbol} caption={`Largest listed companies in ${peers.business}`} />
      <p className="mt-2 text-xs text-muted-foreground">Line of business as BSE classifies it, among the companies classified so far. Prices are the last close.</p>
    </motion.section>
  );
}
