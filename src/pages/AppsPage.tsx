import { Smartphone } from "lucide-react";
import ServiceInfoPage from "@/components/ServiceInfoPage";

const AppsPage = () => (
  <ServiceInfoPage
    seoTitle="Trading Apps for Your Account"
    seoDescription="Your trading and demat account comes with the stockbroker's mobile, web and desktop apps. Rajat Finance in Panipat helps you log in and get started."
    crumb="Trading Apps"
    eyebrow={<><Smartphone className="h-3.5 w-3.5" aria-hidden /> Trading apps</>}
    title="Trading apps for your account"
    intro="Accounts opened through Rajat Finance come with the stockbroker's own apps for phone, web and desktop. We help you install them, log in for the first time and find your way around."
    sections={[
      {
        title: "Mobile, web and desktop",
        body: "You can place orders, watch prices and see your holdings on your phone, in a browser or on a desktop terminal. The login details arrive from the stockbroker once your account is active.",
      },
      {
        title: "First login, done together",
        body: "Bring your phone to our Panipat office, or call us, and we will set up the app, your PIN and two-factor login with you.",
      },
      {
        title: "Research stays here",
        body: "Live prices, the screener, IPO tracking, F&O and FII/DII data stay free on this website, with or without an account.",
      },
      {
        title: "Trouble logging in?",
        body: "Call or WhatsApp us. Password resets and account blocks are handled by the stockbroker; we raise the request for you and follow it up.",
      },
    ]}
    ctaLabel="Open an account"
    ctaHref="/open-account"
  />
);

export default AppsPage;
