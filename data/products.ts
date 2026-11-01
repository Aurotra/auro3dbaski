import shopierCatalog from "@/data/shopier-catalog.json";

export const shopierStoreUrl = "https://www.shopier.com/auro3dbaski";

export type Product = {
  id: string;
  title: string;
  price: string;
  originalPrice?: string;
  discount?: string;
  imageUrl: string;
  shopierUrl: string;
  description?: string;
  variants?: string[];
};

const LOCAL_IMAGES: Record<string, string> = {
  "41163104": "/images/shop/41163104.webp",
  "50347929": "/images/shop/50347929.webp",
  "49717093": "/images/shop/49717093.webp",
  "49717068": "/images/shop/49717068.webp",
};

/** Shopier vitrininde uzantısız kalan görseller — ürün sayfasındaki çalışan kopya. */
const IMAGE_OVERRIDES: Record<string, string> = {
  "49379876":
    "https://cdn.shopier.app/pictures_large/Auro3dbaski_b83d4424e8766b7674242d77f18e2e2b.png",
  "48020449":
    "https://cdn.shopier.app/pictures_large/Auro3dbaski_5afe9eb02c7e6e15da11ae0272cec0ab.png",
};

const SARDALYA_VARIANTS = [
  "Metalik",
  "Mor",
  "Krem & Soft Pembe",
  "Krem & Pembe",
  "Mavi",
  "Pembe",
];

const KIZILAY_VARIANTS = ["Tabela", "Anahtarlık", "Magnet"];

const DESCRIPTION_BY_ID: Record<string, string> = {
  "41163104": "Kızılay meydanı tabelası — masaüstü ölçek.",
  "50347929": "GTA VI kapak diski. Duvar / raf dekoru.",
  "49717093": "Sardalya kutu formunda takı kutusu. Metalik.",
  "49717068": "Sardalya kutu formunda takı kutusu. Mor.",
  "49379931": "Sardalya kutu formunda takı kutusu. Krem ve soft pembe.",
  "49379907": "Sardalya kutu formunda takı kutusu. Krem ve pembe.",
  "49379876": "Sardalya kutu formunda takı kutusu. Mavi.",
  "49379845": "Sardalya kutu formunda takı kutusu. Pembe.",
  "48304917": "Chameleon figür — altı poz.",
  "48020449": "Nissan Skyline RB26 kesit motor. Vitrin modeli.",
  "47251112": "Kart okuyucu / ödeme asası formu.",
  "44278985": "Saat standı. Masaüstü düzen.",
  "43560642": "Anı Müzesi eki: çerçeve, figür, eser seti.",
  "43559813": "Kişiye özel Anı Müzesi — 3D çerçeve.",
  "42365663": "Yılbaşı temalı Stitch figürü.",
  "42129542": "LUMİRA ambiyans ışığı. Atölye lambası.",
  "41369888": "Kızılay tabelası anahtarlık ölçeği.",
  "41369851": "Kızılay tabelası magnet.",
  "50535760": "Eriyen damla formunda duvar rafı.",
  "50683470": "Lego brick görünümlü çekmeceli masaüstü organizer. 2'li set.",
  "51574530": "Savaşçı kedi figürü.",
  "52104026": "Dolunay formunda dekoratif gece lambası.",
};

const VARIANTS_BY_ID: Record<string, string[]> = {
  "41163104": KIZILAY_VARIANTS,
  "41369888": KIZILAY_VARIANTS,
  "41369851": KIZILAY_VARIANTS,
  "49717093": SARDALYA_VARIANTS,
  "49717068": SARDALYA_VARIANTS,
  "49379931": SARDALYA_VARIANTS,
  "49379907": SARDALYA_VARIANTS,
  "49379876": SARDALYA_VARIANTS,
  "49379845": SARDALYA_VARIANTS,
};

export function decorateProduct(product: Product): Product {
  return {
    ...product,
    imageUrl:
      LOCAL_IMAGES[product.id] ??
      IMAGE_OVERRIDES[product.id] ??
      product.imageUrl,
    description: product.description ?? DESCRIPTION_BY_ID[product.id],
    variants: product.variants ?? VARIANTS_BY_ID[product.id],
  };
}

/**
 * Shopier canlı çekimi düşerse kullanılan son doğrulanmış vitrin.
 * `data/shopier-catalog.json` cron / sync script ile güncellenir.
 */
export const products: Product[] = (
  shopierCatalog as Product[]
).map(decorateProduct);
