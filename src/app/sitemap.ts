import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { siteConfig } from "@/config/site";
import { nutritionistConfig } from "@/config/nutritionist";
import { articleModifiedAt } from "@/lib/editorial-dates";

// Bound stale metadata after external editorial imports as well as normal
// CMS revalidatePath calls. Article lastmod still comes only from editorial dates.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = siteConfig.url;

  const posts = await prisma.post.findMany({
    where: {
      status: "PUBLISHED",
      language: "pt",
    },
    select: {
      slug: true,
      publishedAt: true,
      editorialUpdatedAt: true,
    },
  });

  const staticPages: MetadataRoute.Sitemap = [
    { url: nutritionistConfig.authorUrl, changeFrequency: "weekly", priority: 0.7 },
    { url: `${baseUrl}/pt/politica-editorial`, changeFrequency: "yearly", priority: 0.4 },
    {
      url: `${baseUrl}/pt`,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${baseUrl}/pt/artigos`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/pt/sobre`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/pt/contato`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/pt/politica-de-privacidade`,
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: `${baseUrl}/pt/politica-de-cookies`,
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: `${baseUrl}/pt/termos-de-uso`,
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: `${baseUrl}/pt/disclaimer`,
      changeFrequency: "yearly",
      priority: 0.4,
    },
  ];

  const articlePages = posts.map((post) => ({
    url: `${baseUrl}/pt/artigos/${post.slug}`,
    lastModified: articleModifiedAt(post),
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  return [...staticPages, ...articlePages];
}
