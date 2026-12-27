import FundsAbroad from "@/components/world/FundsAbroad";
import InvestAbroad from "@/components/world/InvestAbroad";
import WorldPage from "@/components/world/WorldPage";
import { marketBySlug } from "@/lib/market-pages";

const US = marketBySlug("us")!;
const FAQS = [
  { q: "How can I invest in US stocks from India?", a: "Through India INX Global Access in GIFT City: open an account online with India INX Global Access, fund it from your Indian bank under the Liberalised Remittance Scheme, and trade US stocks and ETFs on its app or browser platform. The international broker holds the account." },
  { q: "What does it cost?", a: "No monthly charge; brokerage of 0.25% of trade value with a minimum of USD 1 per executed order on US-listed stocks and ETFs; withdrawals free for resident Indians and USD 10 for non-residents; plus small regulatory fees and GST for residents." },
  { q: "Can I do it without sending money abroad?", a: "Some Indian mutual funds invest in foreign shares and are bought and sold in rupees. The ones that invest in the United States are listed on this page, and those for other markets on each market's own page." },
];

/** /global-markets/invest - the two ways an Indian resident reaches foreign shares: an account abroad, or a rupee fund. */
export default function WorldInvestPage() {
  return (
    <WorldPage
      title="Invest abroad from India"
      seoTitle="Invest in US Stocks From India: Account, Charges and Rules"
      description="How to buy US stocks and ETFs from India through India INX Global Access in GIFT City: opening an account, funding it under LRS, charges, and Indian funds that invest abroad."
      crumb="Invest from India"
      state="ready"
      faq={FAQS}
    >
      <InvestAbroad />
      <FundsAbroad market={US} />
    </WorldPage>
  );
}
