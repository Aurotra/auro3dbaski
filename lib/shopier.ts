import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import {
  decorateProduct,
  products as fallbackProducts,
  shopierStoreUrl,
  type Product,
} from "@/data/products";
import { fetchText } from "@/lib/http";

export const SHOPIER_REVALIDATE_SECONDS = 300;
export const SHOPIER_CACHE_TAG = "shopier-products";
export const SHOPIER_USERNAME = "auro3dbaski";

const SHOPIER_STORE_URLS = [
  shopierStoreUrl,
  "https://www.shopier.com/Auro3dbaski",
];

const SEARCH_PRODUCT_URL = `https://www.shopier.com/s/api/v1/search_product/${SHOPIER_USERNAME}`;

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";

export type ShopierCatalog = {
  products: Product[];
  source: "live" | "fallback";
};

type ShopierPrice = {
  price_legacy_formatted?: string;
};

type ShopierApiProduct = {
  id: number | string;
  name?: string;
  link?: string;
  price?: ShopierPrice;
  original_price?: ShopierPrice;
  is_product_discounted?: boolean;
  is_discounted?: boolean;
  primary_image?: string;
  labels?: {
    discounted_product?: { enabled?: boolean; rate?: string | number };
  };
};

type ShopierApiResponse = {
  status?: number | boolean;
  products?: ShopierApiProduct[];
  image_endpoints?: { mid?: string; large?: string };
  show_more?: boolean;
};

type ShopierSession = {
  html: string;
  cookie: string;
  csrf: string;
};

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function extractCsrf(html: string): string | null {
  return (
    html.match(/name="csrf-token"\s+content="([^"]+)"/)?.[1] ??
    html.match(/content="([^"]+)"\s+name="csrf-token"/)?.[1] ??
    null
  );
}

function cookieFromResponse(res: Response): string {
  const anyHeaders = res.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const parts =
    typeof anyHeaders.getSetCookie === "function"
      ? anyHeaders.getSetCookie()
      : [];
  if (parts.length === 0) {
    const single = res.headers.get("set-cookie");
    return single ? single.split(";")[0] : "";
  }
  return parts.map((c) => c.split(";")[0]).filter(Boolean).join("; ");
}

function extractProductListHtml(html: string): string | null {
  const after = html.split('id="shopier--product-list-section"')[1];
  if (!after) return null;
  return (
    after.split('id="shopier--product-card-template-canvas"')[0] ?? after
  );
}

function attrPrice(
  body: string,
  kind: "price-current" | "price-old",
): string | undefined {
  const forward = body.match(new RegExp(`${kind}[^>]*data-price="([^"]+)"`));
  if (forward?.[1]) return decodeEntities(forward[1]);
  const reverse = body.match(new RegExp(`data-price="([^"]+)"[^>]*${kind}`));
  return reverse?.[1] ? decodeEntities(reverse[1]) : undefined;
}

function midImageUrl(fileName: string | undefined, midBase?: string): string {
  if (!fileName) return "";
  // Shopier bazen uzantısız / bozuk dosya adı döner.
  if (fileName.endsWith(".")) return "";
  const base = midBase ?? "https://cdn.shopier.app/pictures_mid/";
  return `${base}${fileName}`;
}

function parseTl(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number(
    value.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, ""),
  );
  return Number.isFinite(n) ? n : null;
}

function discountLabel(
  price: string,
  originalPrice: string,
  rate: string | number | undefined,
): string | undefined {
  if (rate != null && String(rate) !== "0" && String(rate) !== "") {
    return `%${rate} İndirim`;
  }
  const current = parseTl(price);
  const previous = parseTl(originalPrice);
  if (!current || !previous || previous <= current) return undefined;
  const computed = Math.round((1 - current / previous) * 100);
  return computed > 0 ? `%${computed} İndirim` : undefined;
}

function mapApiProduct(
  item: ShopierApiProduct,
  imageMid?: string,
): Product | null {
  const id = String(item.id);
  const title = decodeEntities(item.name ?? "");
  const price = item.price?.price_legacy_formatted?.trim();
  if (!id || !title || !price) return null;

  const discounted =
    item.is_product_discounted ||
    item.is_discounted ||
    item.labels?.discounted_product?.enabled;
  const originalRaw = item.original_price?.price_legacy_formatted?.trim();
  const originalPrice =
    discounted && originalRaw && originalRaw !== "0,00 TL" && originalRaw !== price
      ? originalRaw
      : undefined;
  const discount = originalPrice
    ? discountLabel(price, originalPrice, item.labels?.discounted_product?.rate)
    : undefined;

  return decorateProduct({
    id,
    title,
    price,
    originalPrice,
    discount,
    imageUrl: midImageUrl(item.primary_image, imageMid),
    shopierUrl:
      item.link?.trim() ||
      `https://www.shopier.com/${SHOPIER_USERNAME}/${id}`,
  });
}

export function parseShopierHtml(html: string): Product[] {
  const section = extractProductListHtml(html);
  if (!section) return [];

  const items: Product[] = [];
  const seen = new Set<string>();
  const cards = section.matchAll(
    /data-back-id="(\d+)"([\s\S]*?)(?=data-back-id="\d+"|$)/g,
  );

  for (const match of cards) {
    const id = match[1];
    if (seen.has(id)) continue;

    const body = match[2];
    const title = decodeEntities(
      body.match(
        /shopier-store--store-product-card-title">([^<]*)<\/h3>/,
      )?.[1] ?? "",
    );
    const price = attrPrice(body, "price-current") ?? attrPrice(body, "price-old");
    if (!title || !price) continue;

    seen.add(id);

    const imageUrl =
      body.match(/src="(https:\/\/cdn\.shopier\.app\/[^"]+)"/)?.[1] ?? "";
    const originalPrice = attrPrice(body, "price-old");
    const discount = decodeEntities(
      body.match(/badge-discount">([^<]+)</)?.[1] ?? "",
    );

    items.push(
      decorateProduct({
        id,
        title,
        price,
        imageUrl,
        shopierUrl: `https://www.shopier.com/${SHOPIER_USERNAME}/${id}`,
        originalPrice:
          originalPrice && originalPrice !== price ? originalPrice : undefined,
        discount: discount || undefined,
      }),
    );
  }

  return items;
}

async function fetchShopierSession(
  forceFresh = false,
): Promise<ShopierSession | null> {
  for (const url of SHOPIER_STORE_URLS) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 20_000);
        const res = await fetch(url, {
          signal: controller.signal,
          redirect: "follow",
          ...(forceFresh
            ? { cache: "no-store" as const }
            : { next: { revalidate: SHOPIER_REVALIDATE_SECONDS } }),
          headers: {
            "User-Agent": BROWSER_UA,
            Accept:
              "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
            Referer: "https://www.shopier.com/",
            "Cache-Control": "no-cache",
            "Sec-Fetch-Dest": "document",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-Site": "none",
            "Upgrade-Insecure-Requests": "1",
          },
        });
        clearTimeout(timer);
        if (!res.ok) continue;
        const html = await res.text();
        if (!html.includes("shopier--product-list-section")) continue;
        const csrf = extractCsrf(html);
        if (!csrf) continue;
        return { html, cookie: cookieFromResponse(res), csrf };
      } catch {
        // next attempt / url
      }
    }
  }
  return null;
}

async function fetchShopierPage(
  session: ShopierSession,
  offset: number,
  forceFresh: boolean,
): Promise<ShopierApiResponse | null> {
  const body = new URLSearchParams({
    start: "50",
    offset: String(offset),
    filter: "0",
    sort: "0",
    filterMinPrice: "",
    filterMaxPrice: "",
    datesort: "-1",
    pricesort: "-1",
    value: "",
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(SEARCH_PRODUCT_URL, {
      method: "POST",
      signal: controller.signal,
      redirect: "follow",
      ...(forceFresh
        ? { cache: "no-store" as const }
        : { next: { revalidate: SHOPIER_REVALIDATE_SECONDS } }),
      headers: {
        "User-Agent": BROWSER_UA,
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Accept: "application/json, text/javascript, */*; q=0.01",
        Origin: "https://www.shopier.com",
        Referer: shopierStoreUrl,
        "X-Requested-With": "XMLHttpRequest",
        "X-CSRF-TOKEN": session.csrf,
        ...(session.cookie ? { Cookie: session.cookie } : {}),
      },
      body,
    });
    if (!res.ok) return null;
    return (await res.json()) as ShopierApiResponse;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchShopierViaApi(
  session: ShopierSession,
  forceFresh = false,
): Promise<Product[]> {
  const collected: ShopierApiProduct[] = [];
  let imageMid: string | undefined;
  let offset = 0;

  for (let page = 0; page < 20; page += 1) {
    const json = await fetchShopierPage(session, offset, forceFresh);
    if (!json) {
      if (page === 0) return [];
      break;
    }
    imageMid = json.image_endpoints?.mid ?? imageMid;
    const batch = Array.isArray(json.products) ? json.products : [];
    if (batch.length === 0) break;
    collected.push(...batch);
    if (!json.show_more) break;
    offset += batch.length;
  }

  const seen = new Set<string>();
  const products: Product[] = [];
  for (const item of collected) {
    const mapped = mapApiProduct(item, imageMid);
    if (!mapped || seen.has(mapped.id)) continue;
    seen.add(mapped.id);
    products.push(mapped);
  }
  return products;
}

async function fetchShopierUncached(
  forceFresh = false,
): Promise<ShopierCatalog> {
  const session = await fetchShopierSession(forceFresh);
  if (!session) {
    // Son çare: önbelleksiz düz HTML (CSRF olmadan kart parse).
    const html = await fetchText(shopierStoreUrl, {
      timeoutMs: 20_000,
      revalidate: forceFresh ? undefined : SHOPIER_REVALIDATE_SECONDS,
      headers: {
        Referer: "https://www.shopier.com/",
      },
    });
    if (!html) throw new Error("shopier-fetch-failed");
    const parsed = parseShopierHtml(html);
    if (parsed.length === 0) throw new Error("shopier-parse-empty");
    return { products: parsed, source: "live" };
  }

  const fromApi = await fetchShopierViaApi(session, forceFresh);
  if (fromApi.length > 0) {
    return { products: fromApi, source: "live" };
  }

  const fromHtml = parseShopierHtml(session.html);
  if (fromHtml.length === 0) throw new Error("shopier-parse-empty");
  return { products: fromHtml, source: "live" };
}

const getShopierProductsCached = unstable_cache(
  () => fetchShopierUncached(false),
  ["shopier-products-v7"],
  { revalidate: SHOPIER_REVALIDATE_SECONDS, tags: [SHOPIER_CACHE_TAG] },
);

function fallbackCatalog(): ShopierCatalog {
  return {
    products: fallbackProducts.map(decorateProduct),
    source: "fallback",
  };
}

export async function getShopierProducts(): Promise<ShopierCatalog> {
  try {
    return await getShopierProductsCached();
  } catch (error) {
    console.error(
      "shopier catalog fell back",
      error instanceof Error ? error.message : error,
    );
    return fallbackCatalog();
  }
}

function bustShopierCache() {
  try {
    // Next 15+ iki argüman bekleyebilir; eski imza da hâlâ çalışır.
    (
      revalidateTag as (tag: string, profile?: string | { expire?: number }) => void
    )(SHOPIER_CACHE_TAG, { expire: 0 });
  } catch {
    revalidateTag(SHOPIER_CACHE_TAG);
  }
  revalidatePath("/magaza");
  revalidatePath("/");
}

export async function syncShopierCatalog(): Promise<ShopierCatalog> {
  bustShopierCache();
  try {
    return await fetchShopierUncached(true);
  } catch (error) {
    console.error(
      "shopier sync fell back",
      error instanceof Error ? error.message : error,
    );
    return fallbackCatalog();
  }
}
