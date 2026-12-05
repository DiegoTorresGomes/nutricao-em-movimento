"use client";
import { useEffect } from "react";
import { CONSENT_CHANGED, CONSENT_STORAGE_KEY, readConsent } from "@/lib/consent";
import { applyConsentServices, trackAnalyticsEvent } from "@/lib/consent-services";
import { CMP_CHANGED, startGoogleCmp } from "@/lib/google-cmp";
/** Mounted only by PublicLayout. One direct GA loader, gated by consent; no manual page_view. */
export function ConsentedAnalytics() {
  useEffect(() => {
    const update = () => applyConsentServices(readConsent(), process.env.NEXT_PUBLIC_GA_ID);
    const storage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== CONSENT_STORAGE_KEY) return;
      readConsent(true);
      update();
    };
    const trackContactClick = (event: MouseEvent) => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      if (event.type === "auxclick" && event.button !== 1) return;

      const link = event.target.closest<HTMLAnchorElement>("a[data-analytics-event]");
      const name = link?.dataset.analyticsEvent;
      if (name === "click_whatsapp" || name === "click_agendamento") trackAnalyticsEvent(name);
    };
    window.addEventListener(CMP_CHANGED, update);
    startGoogleCmp();
    update();
    window.addEventListener(CONSENT_CHANGED, update);
    window.addEventListener("storage", storage);
    window.addEventListener("focus", update);
    document.addEventListener("click", trackContactClick);
    document.addEventListener("auxclick", trackContactClick);
    return () => {
      window.removeEventListener(CMP_CHANGED, update);
      window.removeEventListener(CONSENT_CHANGED, update);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", update);
      document.removeEventListener("click", trackContactClick);
      document.removeEventListener("auxclick", trackContactClick);
    };
  }, []);
  return null;
}
