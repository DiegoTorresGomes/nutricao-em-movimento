import type { Metadata } from "next";
import DocumentLayout, { metadata as documentMetadata } from "../_document/DocumentLayout";

export { viewport } from "../_document/DocumentLayout";

export const metadata: Metadata = {
  title: documentMetadata.title,
  robots: { index: false, follow: false },
};

export default function OperationalLayout({ children }: { children: React.ReactNode }) {
  return <DocumentLayout>{children}</DocumentLayout>;
}
