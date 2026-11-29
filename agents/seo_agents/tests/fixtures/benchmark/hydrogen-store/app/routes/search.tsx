import type { Route } from "./+types/search";

export function meta() {
  return [{ title: "Search" }];
}

export default function Search() {
  return (
    <main>
      <h1>Search</h1>
      <form action="/search"><input name="q" /></form>
    </main>
  );
}
