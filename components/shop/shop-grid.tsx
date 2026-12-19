import { ProductCard } from "@/components/shop/product-card";
import { type Product } from "@/data/products";

export function ShopGrid({ products }: { products: Product[] }) {
  if (products.length === 0) {
    return (
      <p className="rounded-md border border-white/10 bg-ink-soft p-5 text-sm text-muted">
        Vitrin şu an güncelleniyor. Özel parça için teklif formunu kullanabilirsiniz.
      </p>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {products.map((item) => (
        <ProductCard key={item.id} product={item} />
      ))}
    </ul>
  );
}
