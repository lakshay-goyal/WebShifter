export function ProductForm({ product }: { product: { id: string; title: string } }) {
  return (
    <form method="post" action="/cart">
      <input type="hidden" name="merchandiseId" value={product.id} />
      <button type="submit">Add to cart</button>
    </form>
  );
}
