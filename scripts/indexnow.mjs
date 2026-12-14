// Submits every URL in the live sitemap to IndexNow (Bing, Yandex, Seznam, Naver, and others).
// Usage: npm run indexnow   |   SITE_URL=https://asauvia.com INDEXNOW_KEY=... DRY_RUN=1 npm run indexnow
//
// IndexNow takes one host per request, and each host must serve the key file at its root.
// The sitemap mixes hosts (the blog lives on blog.asauvia.com), so URLs are grouped by host and
// each group is submitted separately with that host's own keyLocation.

const DEFAULT_KEY = "37bdb39371084661d6278813db9ceef4";
const ENDPOINT = "https://api.indexnow.org/indexnow";

const siteUrl = (process.env.SITE_URL || "https://asauvia.com").replace(/\/+$/, "");
const key = process.env.INDEXNOW_KEY || DEFAULT_KEY;
const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true";

async function main() {
  const sitemapUrl = `${siteUrl}/sitemap.xml`;
  const res = await fetch(sitemapUrl);
  if (!res.ok) throw new Error(`Failed to fetch ${sitemapUrl}: HTTP ${res.status}`);
  const xml = await res.text();

  const urlList = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  if (urlList.length === 0) throw new Error(`No <loc> entries found in ${sitemapUrl}`);

  const byHost = new Map();
  for (const url of urlList) {
    const host = new URL(url).host;
    byHost.set(host, [...(byHost.get(host) ?? []), url]);
  }

  for (const [host, urls] of byHost) {
    const payload = {
      host,
      key,
      keyLocation: `https://${host}/${key}.txt`,
      urlList: urls,
    };

    if (dryRun) {
      console.log(`[dry run] ${urls.length} URLs for ${host}; would POST to ${ENDPOINT}:`);
      console.log(JSON.stringify(payload, null, 2));
      continue;
    }

    const submit = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });
    console.log(`IndexNow responded HTTP ${submit.status} for ${urls.length} URLs on ${host}`);
    if (submit.status !== 200 && submit.status !== 202) {
      const body = await submit.text().catch(() => "");
      if (body) console.error(body);
      process.exitCode = 1;
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
