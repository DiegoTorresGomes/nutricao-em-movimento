export const siteConfig = {
  name: "Nutrição & Movimento",
  url: "https://www.nutricaoemovimento.com",
  homePath: "/pt",
  slogan: "Corpo ativo, mente alinhada, vida em construção.",
  headline: "Nutrição real para uma vida em movimento.",
  description:
    "Conteúdos sobre comportamento alimentar, emagrecimento sustentável e Bem-Estar Nutricional para quem busca saúde, constância e equilíbrio sem radicalismos.",
  instagramUrl: "https://www.instagram.com/nutri_lyn_weverlynalves",
  disclaimer:
    "As informações deste site têm caráter educativo e não substituem avaliação individualizada com nutricionista.",
};

export const siteHomeUrl = `${siteConfig.url}${siteConfig.homePath}`;
export const siteWebsiteId = `${siteHomeUrl}#website`;
export const siteBlogId = `${siteHomeUrl}#blog`;

export const sitePublisherSchema = {
  "@type": "Organization",
  "@id": `${siteHomeUrl}#organization`,
  name: siteConfig.name,
  url: siteHomeUrl,
  logo: {
    "@type": "ImageObject",
    url: `${siteConfig.url}/apple-icon`,
    width: 180,
    height: 180,
  },
};
