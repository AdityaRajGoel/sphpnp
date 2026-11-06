import { Banknote } from "lucide-react";
import ServiceInfoPage from "@/components/ServiceInfoPage";

const FundTransferPage = () => (
  <ServiceInfoPage
    seoTitle="Adding Money to Your Trading Account"
    seoDescription="How to add funds to and withdraw from your trading account: UPI, net banking and payouts. Rajat Finance in Panipat helps with any transfer."
    crumb="Fund Transfer"
    eyebrow={<><Banknote className="h-3.5 w-3.5" aria-hidden /> Fund transfer</>}
    title="Adding money to your trading account"
    intro="Money for trading goes to the stockbroker that holds your account, from a bank account registered in your name. This page explains the ways to pay in and take money out; ask us for the exact account details."
    sections={[
      {
        title: "Pay in through the app",
        body: "The quickest way is UPI or net banking from inside your trading app. The money shows in your trading balance within minutes.",
      },
      {
        title: "Only from your own bank account",
        body: "SEBI rules allow payments only from bank accounts registered on your trading account. Third-party transfers and cash are refused and returned.",
      },
      {
        title: "Bank transfer or cheque",
        body: "For NEFT, RTGS or a cheque you need the stockbroker's client collection account details. Call or WhatsApp us and we will send them, so you never pay into an account copied from elsewhere.",
      },
      {
        title: "Withdrawals",
        body: "Request a payout in the app. It is paid to your registered bank account, usually the next working day after settlement.",
      },
    ]}
  />
);

export default FundTransferPage;
