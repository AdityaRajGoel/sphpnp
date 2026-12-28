import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import TrendChart from "@/components/economy/TrendChart";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import { CryptoNotice } from "@/components/world/CryptoRules";
import FactsTable, { ReportNotice } from "@/components/world/FactsTable";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import NetworkFigures from "@/components/world/supply/Bitcoin";
import { shortDate } from "@/lib/market-data";
import { marketBySlug } from "@/lib/market-pages";
import { getReport } from "@/lib/market-reports";
import { plain, signed } from "@/lib/world-instruments";

const HOUR = 60 * 60_000;
const ADJUSTMENTS_SHOWN = 10;

/** /global-markets/crypto/bitcoin-network - coins issued, the next halving, computing power and who mines. */
export default function BitcoinNetworkPage() {
  const report = useQuery({ queryKey: ["market-report", "bitcoin-network"], queryFn: () => getReport("bitcoin-network"), staleTime: HOUR });
  const network = report.data;
  return (
    <WorldPage
      title="The Bitcoin network"
      seoTitle="Bitcoin Halving, Supply, Hash Rate and Mining Pools"
      description="How many bitcoin exist, when the next halving is due, how much computing power secures the network and which mining pools find the blocks."
      market={marketBySlug("crypto")}
      crumb="Bitcoin network"
      state={stateOf(report)}
      stats={network && <HeaderStat label="Latest block" value={plain(network.height, "", 0)} />}
      source="Figures from mempool.space, once a day. The number of coins is worked out from the height of the chain."
      faq={[
        { q: "What is a halving?", a: "Every 210,000 blocks, about four years, the number of new coins a block pays is cut in half. It is written into the software and slows the supply until no new coins are made, around the year 2140." },
        { q: "Is the halving date exact?", a: "No. It is fixed by block count, not by the calendar. The month shown assumes a block every ten minutes, and the real pace drifts a little either way." },
        { q: "What is hash rate?", a: "How many guesses all the miners together make each second to find the next block. More guesses make it dearer for anyone to rewrite past payments." },
        { q: "What is a mining pool?", a: "A group of miners who share the reward. The pool finds the block, but the machines belong to many owners, who can leave for another pool." },
      ]}
    >
      <CryptoNotice />
      <div className="mt-8">
        {network ? (
          <>
            <NetworkFigures network={network} />
            <section aria-labelledby="power" className="mt-12 scroll-mt-28">
              <SectionHeading id="power" title="Computing power over three years" subtitle="Exahashes a second, week by week." />
              <Card className="mt-4 p-4 sm:p-5">
                <TrendChart data={network.hashrate.map(([x, v]) => ({ x, power: v }))} series={[{ key: "power", name: "Hash rate" }]} formatX={shortDate} formatY={(v) => `${plain(v, "", 0)} EH/s`} formatTick={(v) => plain(v, "", 0)} height={280} label={`Bitcoin hash rate since ${shortDate(network.hashrate[0][0])}, now ${plain(network.now, "", 0)} exahashes a second`} />
              </Card>
            </section>
            <div className="mt-12 grid gap-x-8 gap-y-12 lg:grid-cols-2 [&>*]:min-w-0">
              <section aria-labelledby="pools" className="scroll-mt-28">
                <SectionHeading id="pools" title="Who finds the blocks" subtitle={`Mining pools over the past month, ${plain(network.pools.month, "", 0)} blocks in all.`} />
                <div className="mt-4">
                  <FactsTable
                    caption="Mining pools over the past month" head="Pool" columns={["Blocks", "Share"]}
                    rows={[...network.pools.rows, ...(network.pools.others > 0 ? [{ name: "All others", blocks: network.pools.others }] : [])].map((p) => { const share = (p.blocks / network.pools.month) * 100; return { key: p.name, name: p.name, share, cells: [plain(p.blocks, "", 0), plain(share, "%")] }; })}
                  />
                </div>
              </section>
              <section aria-labelledby="difficulty" className="scroll-mt-28">
                <SectionHeading id="difficulty" title="Changes in difficulty" subtitle="About every two weeks the puzzle is made harder or easier, to keep blocks ten minutes apart." />
                <div className="mt-4">
                  <FactsTable caption="Changes in mining difficulty" head="Date" columns={["Block", "Change"]} limit={ADJUSTMENTS_SHOWN} rows={network.adjustments.map((a) => ({ key: String(a.height), name: shortDate(a.date), cells: [plain(a.height, "", 0), signed(a.change, "%", 2)] }))} />
                </div>
              </section>
            </div>
          </>
        ) : <ReportNotice loading={report.isLoading} />}
      </div>
      <p className="mt-8 text-sm text-muted-foreground">Price and long-run returns: <Link to="/global-markets/crypto/bitcoin" className="underline underline-offset-4 hover:text-secondary">Bitcoin</Link>.</p>
    </WorldPage>
  );
}
