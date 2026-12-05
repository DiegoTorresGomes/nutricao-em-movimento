import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import DocumentLayout from "./_document/DocumentLayout";
import NotFound from "./not-found";

export { viewport } from "./_document/DocumentLayout";

export const metadata: Metadata = {
  title: `Página não encontrada | ${siteConfig.name}`,
};

export default function GlobalNotFound() {
  return <DocumentLayout><NotFound /></DocumentLayout>;
}
