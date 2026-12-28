import Figures from "@/components/world/Figures";
import { shortDate } from "@/lib/market-data";
import { monthName, type Network } from "@/lib/market-reports";
import { plain, signed } from "@/lib/world-instruments";

const MOST_COINS = 21_000_000;
const whole = (v: number) => plain(v, "", 0);

export default function NetworkFigures({ network }: { network: Network }) {
  const last = network.adjustments[0];
  return (
    <Figures
      label="The Bitcoin network" figures={[
        { label: "Coins issued so far", value: whole(network.issued), note: `${plain((network.issued / MOST_COINS) * 100, "%")} of the 21 million there can be` },
        { label: "New coins in each block", value: String(network.reward), note: "A block is found about every ten minutes" },
        { label: "Next halving", value: `About ${monthName(network.halving.about)}`, note: `${whole(network.halving.blocksLeft)} blocks away, then ${network.halving.reward} coins a block` },
        { label: "Computing power", value: `${whole(network.now)} exahashes a second`, note: "Guesses the miners make, in billions of billions" },
        ...(last ? [{ label: "Last change in difficulty", value: signed(last.change), note: shortDate(last.date) }] : []),
      ]}
    />
  );
}
