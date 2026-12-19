import { ShopGrid } from "@/components/shop/shop-grid";
import { products } from "@/data/products";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = pageMeta({
  title: "Vitrin",
  description:
    "Auro 3D Baskı atölyesinden çıkan parçalar. Tanıtım vitrini; üretim talebi için teklif alın.",
  path: "/magaza",
});

export default function MagazaPage() {
  const listing = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${site.name} vitrin`,
    description:
      "Atölyeden çıkan parçaların tanıtım vitrini. Fiyat ve doğrudan satış yoktur.",
    url: `${site.url}/magaza`,
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(listing) }}
      />
      <p className="font-mono text-[0.72rem] uppercase tracking-[0.16em] text-accent">
        Vitrin
      </p>
      <h1 className="mt-3 border-l-4 border-accent pl-4 font-display text-4xl text-text">
        Atölyeden çıkanlar
      </h1>
      <p className="mt-4 max-w-2xl text-muted">
        Parçalar tanıtım amaçlıdır. Benzer bir iş veya özel üretim için teklif
        formunu kullanın.
      </p>
      <div className="mt-10">
        <ShopGrid products={products} />
      </div>
      <p className="mt-10 text-sm text-muted">
        Özel parça için{" "}
        <a href="/ozel-uretim#form" className="text-accent-2">
          teklif alın
        </a>
        {" · "}
        <a href="/iletisim" className="text-accent-2">
          iletişime geçin
        </a>
      </p>
    </div>
  );
}
