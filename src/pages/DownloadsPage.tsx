import { FolderDown } from "lucide-react";
import ServiceInfoPage from "@/components/ServiceInfoPage";

const DownloadsPage = () => (
  <ServiceInfoPage
    seoTitle="Account Forms and KYC"
    seoDescription="KYC, nomination, closure and modification forms for your trading and demat account. Get the current versions from Rajat Finance in Panipat."
    crumb="Forms & KYC"
    eyebrow={<><FolderDown className="h-3.5 w-3.5" aria-hidden /> Forms and KYC</>}
    title="Account forms and KYC"
    intro="Account forms belong to the stockbroker and change when the rules do, so we hand you the current version rather than keeping copies here. Ask for any of them by phone, WhatsApp or at our office."
    sections={[
      {
        title: "Opening an account",
        body: "Most accounts open online with Aadhaar-based e-KYC. Keep your PAN, Aadhaar linked to your mobile, a cancelled cheque or bank statement, and a signature on white paper ready.",
      },
      {
        title: "Changes to your account",
        body: "Address, bank, mobile, email and nominee changes, and adding a segment such as F&O, each need a short form and a document. We check them before submission.",
      },
      {
        title: "Closing an account",
        body: "Closure needs a signed request and, for a demat account with holdings, a transfer instruction.",
      },
      {
        title: "Investor information",
        body: "SEBI's investor charter, grievance routes and SCORES are on our Investor Corner page.",
      },
    ]}
  />
);

export default DownloadsPage;
