import { Vault } from "lucide-react";
import ServiceInfoPage from "@/components/ServiceInfoPage";

const DepositoryServicesPage = () => (
  <ServiceInfoPage
    seoTitle="Demat Accounts Explained"
    seoDescription="What a demat account is, how NSDL and CDSL hold your shares, and how pledging, transfers and corporate actions work. Help in person in Panipat."
    crumb="Demat Accounts"
    eyebrow={<><Vault className="h-3.5 w-3.5" aria-hidden /> Demat accounts</>}
    title="Demat accounts, explained"
    intro="A demat account holds your shares and other securities electronically, with one of India's two depositories, NSDL or CDSL, through a depository participant. Accounts opened through Rajat Finance are held with our stockbroker's depository participant."
    sections={[
      {
        title: "What sits in it",
        body: "Shares, ETFs, bonds, government securities and mutual fund units in demat form. Each holding is in your name at the depository, separate from the broker's own assets.",
      },
      {
        title: "Pledging for margin",
        body: "You can pledge holdings to get margin for trading without selling them. The pledge is created and released online, each time confirmed by you with an OTP.",
      },
      {
        title: "Transfers and nominees",
        body: "Move shares between your own demat accounts or gift them, and add up to ten nominees. We help fill and submit the forms.",
      },
      {
        title: "Statements you can check",
        body: "NSDL and CDSL each send a consolidated account statement every month you transact, so you can check every holding independently.",
      },
    ]}
    ctaLabel="Open an account"
    ctaHref="/open-account"
  />
);

export default DepositoryServicesPage;
