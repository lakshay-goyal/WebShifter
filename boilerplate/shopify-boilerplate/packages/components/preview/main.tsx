import { useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { Hero, type HeroVariant, type HeroTone } from "../src/patterns/hero";
import { Button } from "../src/actions/button";
import { ProductGrid } from "../src/patterns/product-grid";
import { ProductCard } from "../src/commerce/product-card";
import { EmptyState } from "../src/feedback/empty-state";
import { Alert } from "../src/feedback/alert";
import { ExpansionPreview } from "./expansion";
import "./styles.css";

const image = { src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='480'%3E%3Crect fill='%23d9ddd7' width='640' height='480'/%3E%3Ccircle fill='%238b9c87' cx='320' cy='240' r='100'/%3E%3C/svg%3E", alt: "Abstract sample product" };
const themes: Record<string, CSSProperties> = {
  default: {},
  editorial: { "--ui-primary": "#283b30", "--ui-hero-title-font": "Georgia, serif", "--ui-hero-title-size": "42px", "--ui-hero-title-weight": "400", "--ui-button-padding-x": "32px", "--ui-radius-button": "0px", "--ui-hero-gap": "48px" } as CSSProperties,
  expressive: { "--ui-primary": "#6b2780", "--ui-hero-title-font": "system-ui", "--ui-hero-title-size": "36px", "--ui-hero-title-weight": "700", "--ui-button-padding-x": "24px", "--ui-radius-button": "24px", "--ui-hero-gap": "24px" } as CSSProperties,
};
type Phase = "ready" | "loading" | "empty" | "error" | "sold-out";
function Preview() {
  const [variant, setVariant] = useState<HeroVariant>("split");
  const [tone, setTone] = useState<HeroTone>("surface");
  const [theme, setTheme] = useState("default");
  const [phase, setPhase] = useState<Phase>("ready");
  const [media, setMedia] = useState(true);
  const [position, setPosition] = useState<"start" | "end">("end");
  const [added, setAdded] = useState(false);
  const reload = async () => { setPhase("loading"); await new Promise(resolve => setTimeout(resolve, 300)); setPhase("ready"); };
  return <>
    <h1 className="m-4 text-xl">Commerce component acceptance preview</h1>
    <p className="m-4">Local fixtures for component verification. Actions do not modify a store or place orders.</p>
    <div className="preview-controls">
      <label>Layout<select aria-label="Layout" value={variant} onChange={e => setVariant(e.target.value as HeroVariant)}>{["split", "centered", "overlay", "minimal", "compact"].map(x => <option key={x}>{x}</option>)}</select></label>
      <label>Tone<select aria-label="Tone" value={tone} onChange={e => setTone(e.target.value as HeroTone)}>{["transparent", "surface", "muted", "brand"].map(x => <option key={x}>{x}</option>)}</select></label>
      <label>Theme<select aria-label="Theme" value={theme} onChange={e => setTheme(e.target.value)}>{Object.keys(themes).map(x => <option key={x}>{x}</option>)}</select></label>
      <label>Grid state<select aria-label="Grid state" value={phase} onChange={e => { setPhase(e.target.value as Phase); setAdded(false); }}>{["ready", "loading", "empty", "error", "sold-out"].map(x => <option key={x}>{x}</option>)}</select></label>
      <label>Media position<select aria-label="Media position" value={position} onChange={e => setPosition(e.target.value as "start" | "end")}><option>start</option><option>end</option></select></label>
      <label><input type="checkbox" checked={media} onChange={e => setMedia(e.target.checked)} />Show media</label>
    </div>
    <main className="preview-scope" style={themes[theme]}>
      <Hero variant={variant} tone={tone} mediaPosition={position} titleAs="h2" title="Objects for considered everyday living" description="A shared composition with client-specific typography, spacing, imagery and controls." media={media ? image : undefined} primaryAction={<Button id="preview-action" onClick={reload}>Explore products</Button>} />
      <ProductGrid heading="Fixture catalog" loading={phase === "loading"} loadingCount={3} items={phase === "empty" ? [] : [<ProductCard key="product" href="#sample" title="A long product title that must remain readable at narrow viewport widths" image={image} state={phase === "sold-out" ? "out-of-stock" : "default"} actions={<Button disabled={phase === "sold-out"} onClick={() => setAdded(true)}>{phase === "sold-out" ? "Unavailable" : "Add sample"}</Button>} />]} error={phase === "error" ? <Alert tone="danger" title="Products could not load" action={<Button onClick={reload}>Retry request</Button>}>Try the local fixture again.</Alert> : undefined} empty={<EmptyState title="No products match" description="Change the selected criteria." />} />
      {added ? <p role="status">Sample selection recorded locally</p> : null}
      <Button disabled>Disabled example</Button><Button loading loadingLabel="Updating sample">Loading example</Button>
    </main>
    <ExpansionPreview />
  </>;
}
createRoot(document.getElementById("root")!).render(<Preview />);
