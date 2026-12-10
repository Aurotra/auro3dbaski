/**
 * Shopier vitrinini çeker ve data/shopier-catalog.json dosyasını günceller.
 * Kullanım: node scripts/sync-shopier-catalog.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "data", "shopier-catalog.json");
const USERNAME = "auro3dbaski";
const STORE_URLS = [
  `https://www.shopier.com/${USERNAME}`,
  `https://www.shopier.com/Auro3dbaski`,
];
const SEARCH_URL = `https://www.shopier.com/s/api/v1/search_product/${USERNAME}`;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";

function decodeEntities(value) {
  return String(value ?? "")
    .replace(/&amp;/g, "&")
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function extractCsrf(html) {
  return (
    html.match(/name="csrf-token"\s+content="([^"]+)"/)?.[1] ??
    html.match(/content="([^"]+)"\s+name="csrf-token"/)?.[1] ??
    null
  );
}

function cookieFromResponse(res) {
  const parts =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [];
  if (parts.length === 0) {
    const single = res.headers.get("set-cookie");
    return single ? single.split(";")[0] : "";
  }
  return parts.map((c) => c.split(";")[0]).filter(Boolean).join("; ");
}

function parseTl(value) {
  const n = Number(
    String(value ?? "")
      .replace(/\./g, "")
      .replace(",", ".")
      .replace(/[^\d.]/g, ""),
  );
  return Number.isFinite(n) ? n : null;
}

function discountLabel(price, originalPrice, rate) {
  if (rate != null && String(rate) !== "0" && String(rate) !== "") {
    return `%${rate} İndirim`;
  }
  const current = parseTl(price);
  const previous = parseTl(originalPrice);
  if (!current || !previous || previous <= current) return undefined;
  const computed = Math.round((1 - current / previous) * 100);
  return computed > 0 ? `%${computed} İndirim` : undefined;
}

function mapProduct(item, midBase) {
  const id = String(item.id);
  const title = decodeEntities(item.name);
  const price = item.price?.price_legacy_formatted?.trim();
  if (!id || !title || !price) return null;

  const discounted =
    item.is_product_discounted ||
    item.is_discounted ||
    item.labels?.discounted_product?.enabled;
  const originalRaw = item.original_price?.price_legacy_formatted?.trim();
  const originalPrice =
    discounted &&
    originalRaw &&
    originalRaw !== "0,00 TL" &&
    originalRaw !== price
      ? originalRaw
      : undefined;
  const discount = originalPrice
    ? discountLabel(price, originalPrice, item.labels?.discounted_product?.rate)
    : undefined;

  const fileName = item.primary_image ?? "";
  const imageUrl =
    fileName && !fileName.endsWith(".")
      ? `${midBase ?? "https://cdn.shopier.app/pictures_mid/"}${fileName}`
      : "";

  const product = {
    id,
    title,
    price,
    imageUrl,
    shopierUrl:
      item.link?.trim() || `https://www.shopier.com/${USERNAME}/${id}`,
  };
  if (originalPrice) product.originalPrice = originalPrice;
  if (discount) product.discount = discount;
  return product;
}

async function fetchSession() {
  const failures = [];
  for (const url of STORE_URLS) {
    try {
      const res = await fetch(url, {
        redirect: "follow",
        headers: {
          "User-Agent": UA,
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
          Referer: "https://www.shopier.com/",
        },
      });
      const html = await res.text();
      const csrf = extractCsrf(html);
      const hasList = html.includes("shopier--product-list-section");
      if (!res.ok || !csrf || !hasList) {
        const title = html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "";
        failures.push(
          `${url} status=${res.status} csrf=${Boolean(csrf)} list=${hasList} title=${title.slice(0, 80)}`,
        );
        continue;
      }
      return { html, csrf, cookie: cookieFromResponse(res) };
    } catch (error) {
      failures.push(
        `${url} ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  throw new Error(`shopier-session-failed: ${failures.join(" | ")}`);
}

async function fetchCatalog() {
  const session = await fetchSession();
  const pageSize = 50;
  const collected = [];
  let imageMid;
  let offset = 0;

  for (let page = 0; page < 20; page += 1) {
    const body = new URLSearchParams({
      start: String(pageSize),
      offset: String(offset),
      filter: "0",
      sort: "0",
      filterMinPrice: "",
      filterMaxPrice: "",
      datesort: "-1",
      pricesort: "-1",
      value: "",
    });

    const res = await fetch(SEARCH_URL, {
      method: "POST",
      headers: {
        "User-Agent": UA,
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Accept: "application/json, text/javascript, */*; q=0.01",
        Origin: "https://www.shopier.com",
        Referer: STORE_URLS[0],
        "X-Requested-With": "XMLHttpRequest",
        "X-CSRF-TOKEN": session.csrf,
        ...(session.cookie ? { Cookie: session.cookie } : {}),
      },
      body,
    });

    if (!res.ok) throw new Error(`shopier-api-${res.status}`);
    const json = await res.json();
    imageMid = json.image_endpoints?.mid ?? imageMid;
    const batch = Array.isArray(json.products) ? json.products : [];
    if (batch.length === 0) break;
    collected.push(...batch);
    if (!json.show_more) break;
    offset += batch.length;
  }

  const seen = new Set();
  const products = [];
  for (const item of collected) {
    const product = mapProduct(item, imageMid);
    if (!product || seen.has(product.id)) continue;
    seen.add(product.id);
    products.push(product);
  }

  if (products.length === 0) throw new Error("shopier-map-empty");
  return products;
}

const products = await fetchCatalog();
const previous = fs.existsSync(OUT)
  ? JSON.parse(fs.readFileSync(OUT, "utf8"))
  : [];
const next = `${JSON.stringify(products, null, 2)}\n`;
fs.writeFileSync(OUT, next, "utf8");

const changed = JSON.stringify(previous) !== JSON.stringify(products);
console.log(
  JSON.stringify({
    ok: true,
    count: products.length,
    changed,
    out: path.relative(ROOT, OUT).replaceAll("\\", "/"),
  }),
);
process.exit(changed ? 0 : 0);
