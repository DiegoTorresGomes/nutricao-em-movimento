import type { Metadata } from "next";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ArticleCarousel } from "@/components/sections/ArticleCarousel";
import { ArticleOfWeek } from "@/components/sections/ArticleOfWeek";
import { FeaturedArticles } from "@/components/sections/FeaturedArticles";
import { HomeHero } from "@/components/sections/HomeHero";
import { HomePillars } from "@/components/sections/HomePillars";
import { NewsletterSection } from "@/components/sections/NewsletterSection";
import { NutritionistSection } from "@/components/sections/NutritionistSection";
import { VisualCategories } from "@/components/sections/VisualCategories";
import { getActiveCategories } from "@/lib/categories";
import { getArticleOfWeek, getLatestPublishedPosts, getMostViewedPosts } from "@/lib/posts";
import { getHomeSettings, getNutritionistSettings } from "@/lib/site-settings";
import { nutritionistPersonSchema } from "@/config/nutritionist";
import { siteBlogId, siteConfig, siteHomeUrl, sitePublisherSchema, siteWebsiteId } from "@/config/site";

export const metadata: Metadata = {
  title: { absolute: siteConfig.name },
  description:
    "Nutrição real para uma vida em movimento. Conteúdos sobre comportamento alimentar, emagrecimento sustentável e Bem-Estar Nutricional.",

  alternates: {
    canonical: siteHomeUrl,
  },

  openGraph: {
    title: "Nutrição & Movimento",
    description:
      "Nutrição real para uma vida em movimento. Conteúdos sobre comportamento alimentar, emagrecimento sustentável e Bem-Estar Nutricional.",
    url: siteHomeUrl,
    type: "website",
    images: [
      {
        url: "/images/og/nutricao-em-movimento.jpg",
        width: 1200,
        height: 630,
        alt: "Nutrição & Movimento",
      },
    ],
  },

  twitter: {
    card: "summary_large_image",
    title: "Nutrição & Movimento",
    description:
      "Nutrição real para uma vida em movimento. Conteúdos sobre comportamento alimentar, emagrecimento sustentável e Bem-Estar Nutricional.",
    images: ["/images/og/nutricao-em-movimento.jpg"],
  },
};

type HomePageProps = {
  searchParams?: Promise<{
    newsletter?: string;
  }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const [params, homeSettings, nutritionistSettings, categories, articleOfWeek, latestArticles, mostViewedPosts] =
    await Promise.all([
      searchParams,
      getHomeSettings(),
      getNutritionistSettings(),
      getActiveCategories(),
      getArticleOfWeek(),
      getLatestPublishedPosts(3),
      getMostViewedPosts(8),
    ]);
  const nutritionistSchema = nutritionistPersonSchema;

  const blogSchema = {
    "@context": "https://schema.org",
    "@type": "Blog",
    "@id": siteBlogId,
    name: siteConfig.name,
    description:
      "Conteúdos sobre comportamento alimentar, emagrecimento sustentável e Bem-Estar Nutricional.",
    url: siteHomeUrl,
    inLanguage: "pt-BR",
    isPartOf: { "@id": siteWebsiteId },
    publisher: sitePublisherSchema,
  };

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": siteWebsiteId,
    name: siteConfig.name,
    url: siteHomeUrl,
    inLanguage: "pt-BR",
    publisher: sitePublisherSchema,
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${siteConfig.url}/pt/artigos?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <PublicLayout>
      <main>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(nutritionistSchema).replace(/</g, "\\u003c"),
          }}
        />

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(blogSchema),
          }}
        />

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(websiteSchema),
          }}
        />

        <HomeHero settings={homeSettings} />
        <HomePillars settings={homeSettings} />
        <ArticleOfWeek article={articleOfWeek} />
        <FeaturedArticles articles={latestArticles} />
        <ArticleCarousel articles={mostViewedPosts.map((post) => ({
          slug: post.slug,
          title: post.title,
          description: post.description,
          coverImage: post.coverImage,
          views: post.views,
          category: { name: post.category.name },
        }))} />
        <VisualCategories categories={categories} />
        <NutritionistSection settings={nutritionistSettings} />
        <NewsletterSection status={params?.newsletter} />
      </main>
    </PublicLayout>
  );
}
