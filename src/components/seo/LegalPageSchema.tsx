import { siteConfig, siteHomeUrl, sitePublisherSchema, siteWebsiteId } from "@/config/site";

type LegalPageSchemaProps = {
  title: string;
  /** Path starting with a slash, e.g. "/pt/politica-de-privacidade". */
  path: string;
  description: string;
};

// Emits WebPage + BreadcrumbList JSON-LD for a static legal page.
export function LegalPageSchema({ title, path, description }: LegalPageSchemaProps) {
  const url = `${siteConfig.url}${path}`;

  const webPageSchema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: title,
    description,
    url,
    inLanguage: "pt-BR",
    isPartOf: {
      "@type": "WebSite",
      "@id": siteWebsiteId,
      name: siteConfig.name,
      url: siteHomeUrl,
    },
    publisher: sitePublisherSchema,
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Início",
        item: siteHomeUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: title,
        item: url,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
    </>
  );
}
