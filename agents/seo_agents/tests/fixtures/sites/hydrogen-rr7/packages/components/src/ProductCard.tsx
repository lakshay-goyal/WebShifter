export function ProductCard({ title, href }: { title: string; href: string }) {
  return (
    <a href={href} className="product-card">
      <h3>{title}</h3>
    </a>
  );
}
