import type { Route } from "./+types/home";

export function meta() {
  return [
    { title: "Northwind Outfitters | Waterproof Hiking Gear" },
    { name: "description", content: "Shop waterproof jackets, trail boots and packs built for long days in the hills." },
  ];
}

export default function Home() {
  return (
    <main>
      <section className="hero">
        <h1>Gear for every trail</h1>
        <p>
          Every jacket we sell is seam-taped, field-tested on the West Highland Way and backed by a lifetime repair promise.
        </p>
        <img src="/hero.png" alt="Hiker crossing a ridge in the rain" width="1200" height="600" loading="eager" fetchPriority="high" />
        <a href="/collections/jackets">Shop jackets</a>
        <a href="/products/trail-shell">Trail shell</a>
      </section>
    </main>
  );
}
