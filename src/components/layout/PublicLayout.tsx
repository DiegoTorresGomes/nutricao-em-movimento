import { ConsentedAnalytics } from "@/components/analytics/ConsentedAnalytics";
﻿import { CookieConsent } from "@/components/consent/CookieConsent";
import { consentNoticeBootstrapScript, CONSENT_NOTICE_HIDDEN_RULE, CONSENT_NOTICE_STYLE_ID } from "@/lib/consent";
import { Footer } from "./Footer";
import { Header } from "./Header";

type PublicLayoutProps = {
  children: React.ReactNode;
};

export function PublicLayout({ children }: PublicLayoutProps) {
  return (
    <div className="min-h-screen bg-white text-[#111111]">
      <Header />
      {children}
      <Footer />
      <style id={CONSENT_NOTICE_STYLE_ID}>{CONSENT_NOTICE_HIDDEN_RULE}</style>
      <script dangerouslySetInnerHTML={{ __html: consentNoticeBootstrapScript() }} />
      <CookieConsent renderInitialNotice />
      <ConsentedAnalytics />
    </div>
  );
}
