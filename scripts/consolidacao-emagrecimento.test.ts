import assert from "node:assert/strict";
import test from "node:test";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { config, middleware } from "../src/middleware";
import { consolidationDescription, consolidationSourcePath, consolidationTargetUrl } from "../src/lib/editorial-consolidation";
import { renderInlineEditorialLinks, renderBlocksToHtml } from "../src/lib/editor/render-blocks-to-html";
import { buildConsolidation } from "./build-consolidacao-emagrecimento";

test("A redirects directly with 301 on both hosts, preserving query without open redirect", () => {
  for (const host of ["nutricaoemovimento.com", "www.nutricaoemovimento.com", "127.0.0.1:33118"]) {
    for (const suffix of ["", "/"]) {
      const response = middleware(new NextRequest(`https://${host}${consolidationSourcePath}${suffix}?utm_source=teste&next=https://example.org`));
      assert.equal(response.status, 301);
      assert.equal(response.headers.get("location"), `${consolidationTargetUrl}?utm_source=teste&next=https://example.org`);
      assert.equal(response.body, null);
    }
  }
  const ordinary = middleware(new NextRequest("https://nutricaoemovimento.com/pt?origem=teste", { headers: { host: "nutricaoemovimento.com" } }));
  assert.equal(ordinary.status, 308);
  assert.equal(ordinary.headers.get("location"), "https://www.nutricaoemovimento.com/pt?origem=teste");
  assert.equal(middleware(new NextRequest(consolidationTargetUrl)).status, 200);
});

test("home and its legacy index redirect straight to /pt with the campaign query intact", () => {
  const query = "?utm_source=instagram&utm_campaign=escolhas%20leves&tag=1&tag=2";
  for (const host of ["nutricaoemovimento.com", "www.nutricaoemovimento.com"]) {
    for (const pathname of ["/", "/index.html", "/index.html/"]) {
      const response = middleware(new NextRequest(`http://127.0.0.1:3107${pathname}${query}`, {
        headers: { "x-forwarded-host": host },
      }));
      assert.equal(response.status, 308);
      assert.equal(response.headers.get("location"), `https://www.nutricaoemovimento.com/pt${query}`);
    }
  }

  const local = middleware(new NextRequest(`http://localhost:3107/${query}`));
  assert.equal(local.status, 308);
  assert.equal(local.headers.get("location"), `http://localhost:3107/pt${query}`);

  const nested = middleware(new NextRequest("https://www.nutricaoemovimento.com/pt/artigos/index.html"));
  assert.equal(nested.headers.get("location"), null);
});

test("trailing slash and host normalize together, with the originally requested path and query", () => {
  const canonicalHost = "https://www.nutricaoemovimento.com";
  const query = "?utm_source=auditoria&tag=1&tag=2";
  for (const origin of [canonicalHost, "https://nutricaoemovimento.com"]) {
    for (const path of ["/pt", "/pt/artigos/artigo-existente", "/pt/artigos/rota-inexistente", "/robots.txt", "/api/newsletter/confirm"]) {
      const response = middleware(new NextRequest(`${origin}${path}/${query}`));
      assert.equal(response.status, 308);
      assert.equal(response.headers.get("location"), `${canonicalHost}${path}${query}`);
    }
  }
  // Canonical routes still fall through for normal handling, including 404s.
  const notFound = middleware(new NextRequest(`${canonicalHost}/pt/artigos/rota-inexistente`));
  assert.equal(notFound.headers.get("location"), null);
  const api = middleware(new NextRequest(`${canonicalHost}/api/newsletter/confirm`));
  assert.equal(api.headers.get("cache-control"), "no-store, no-cache, must-revalidate");
});

test("Next assets retain the same-host slash redirect and normal response handling", () => {
  const origin = "https://nutricaoemovimento.com";
  const matches = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: { skipTrailingSlashRedirect: true }, url });
  for (const path of ["/_next/static/chunks/app.js", "/_next/image"]) {
    const slashUrl = `${origin}${path}/?v=1`;
    const normal = `${origin}${path}?v=1`;
    // The router also matches the slashless path before invoking middleware.
    assert.equal(matches(normal), true);
    assert.equal(matches(slashUrl), true);
    const ordinary = middleware(new NextRequest(normal));
    assert.equal(ordinary.headers.get("location"), null);
    assert.equal(ordinary.headers.get("cache-control"), null);
    const response = middleware(new NextRequest(slashUrl));
    assert.equal(response.status, 308);
    assert.equal(response.headers.get("location"), `${origin}${path}?v=1`);
    const proxied = middleware(new NextRequest(`http://localhost:3107${path}/?v=1`, {
      headers: { "x-forwarded-host": "nutricaoemovimento.com" },
    }));
    assert.equal(proxied.headers.get("location"), `${origin}${path}?v=1`);
  }
});

test("inline links escape HTML and cannot introduce an external host or script", () => {
  assert.equal(renderInlineEditorialLinks('<b>[leia](/pt/contato)</b>'), '&lt;b&gt;<a href="/pt/contato">leia</a>&lt;/b&gt;');
  for (const input of ["[x](//evil.example)", "[x](javascript:alert(1))", "[x](/\\evil.example)"]) assert.ok(!renderInlineEditorialLinks(input).includes("<a "));
  assert.equal(renderBlocksToHtml([{id:"plain",type:"paragraph",data:{text:"[literal](/pt/contato)"}}]), "<p>[literal](/pt/contato)</p>");
});

test("conversion retains approved prose and metadata scope excludes other posts", () => {
  const pack = buildConsolidation();
  assert.equal(pack.references.length, 7);
  assert.equal(pack.references[0].doi, "10.1016/j.mcna.2017.08.012");
  assert.equal(pack.bodyLinks.length, 5);
  assert.ok(pack.content.startsWith("<p>Começar a cuidar"));
  assert.equal(consolidationDescription({slug:pack.targetSlug,description:pack.description,seoDescription:pack.seoDescription}), pack.seoDescription);
  assert.equal(consolidationDescription({slug:"other",description:"excerpt",seoDescription:"stored SEO"}), "excerpt");
});
