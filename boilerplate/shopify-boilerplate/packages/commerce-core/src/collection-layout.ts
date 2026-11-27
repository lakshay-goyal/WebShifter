/**
 * Merchant-owned collection page composition (`collection_layout` setting).
 *
 * An empty value reproduces the stock page: breadcrumbs, a split header with
 * the collection image, then the filterable three-column product grid. Bold
 * stores can switch to an oversized display header, colour-blocked cards and
 * editorial bands (story, lookbook) between the header and the grid.
 */
import {
  layoutChoice,
  layoutFail,
  layoutHexList,
  layoutImages,
  layoutInteger,
  layoutLocalPath,
  layoutMedia,
  layoutObject,
  layoutText,
  parseLayoutDocument,
  type LayoutImage,
} from "./layout-fields";

export const COLLECTION_MODULE_TYPES = [
  "breadcrumbs",
  "header",
  "story",
  "lookbook",
  "products",
] as const;
export type CollectionModuleType = (typeof COLLECTION_MODULE_TYPES)[number];
export const COLLECTION_HEADER_STYLES = ["split", "banner", "display"] as const;

export type CollectionModule =
  | { type: "breadcrumbs" }
  | { type: "header"; style: (typeof COLLECTION_HEADER_STYLES)[number] }
  | {
      type: "story";
      title: string;
      description?: string;
      image?: string;
      imageAlt?: string;
      actionLabel?: string;
      actionUrl?: string;
    }
  | { type: "lookbook"; title?: string; images: LayoutImage[] }
  | { type: "products"; columns: 2 | 3 | 4; filters: boolean; cardTones?: string[] };

export interface CollectionLayout {
  version: 1;
  modules: CollectionModule[];
}

export const DEFAULT_COLLECTION_LAYOUT: CollectionLayout = {
  version: 1,
  modules: [
    { type: "breadcrumbs" },
    { type: "header", style: "split" },
    { type: "products", columns: 3, filters: true },
  ],
};

const SCOPE = "collection";
const fail = (message: string): never => layoutFail(SCOPE, message);

function parseModule(value: unknown, index: number): CollectionModule {
  const path = `modules[${index}]`;
  const peek = layoutObject(SCOPE, value, path, [
    "type",
    "style",
    "title",
    "description",
    "image",
    "imageAlt",
    "actionLabel",
    "actionUrl",
    "images",
    "columns",
    "filters",
    "cardTones",
  ]);
  const type =
    layoutChoice(SCOPE, peek.type, COLLECTION_MODULE_TYPES, `${path}.type`) ?? fail(`${path}.type is required`);
  const only = (keys: string[]) => layoutObject(SCOPE, value, path, ["type", ...keys]);
  switch (type) {
    case "breadcrumbs":
      only([]);
      return { type };
    case "header": {
      const input = only(["style"]);
      return { type, style: layoutChoice(SCOPE, input.style, COLLECTION_HEADER_STYLES, `${path}.style`) ?? "split" };
    }
    case "story": {
      const input = only(["title", "description", "image", "imageAlt", "actionLabel", "actionUrl"]);
      const image = layoutMedia(SCOPE, input.image, `${path}.image`);
      const imageAlt = layoutText(SCOPE, input.imageAlt, `${path}.imageAlt`, 300);
      if (image && !imageAlt) fail(`${path}.imageAlt is required with an image`);
      const actionLabel = layoutText(SCOPE, input.actionLabel, `${path}.actionLabel`, 80);
      const actionUrl = layoutLocalPath(SCOPE, input.actionUrl, `${path}.actionUrl`);
      if (Boolean(actionLabel) !== Boolean(actionUrl)) fail(`${path} actionLabel and actionUrl go together`);
      return {
        type,
        title: layoutText(SCOPE, input.title, `${path}.title`, 120) ?? fail(`${path}.title is required`),
        description: layoutText(SCOPE, input.description, `${path}.description`, 1200),
        image,
        imageAlt,
        actionLabel,
        actionUrl,
      };
    }
    case "lookbook": {
      const input = only(["title", "images"]);
      return {
        type,
        title: layoutText(SCOPE, input.title, `${path}.title`, 120),
        images: layoutImages(SCOPE, input.images, `${path}.images`),
      };
    }
    case "products": {
      const input = only(["columns", "filters", "cardTones"]);
      if (input.filters !== undefined && typeof input.filters !== "boolean") fail(`${path}.filters must be a boolean`);
      return {
        type,
        columns: (layoutInteger(SCOPE, input.columns, `${path}.columns`, 2, 4) ?? 3) as 2 | 3 | 4,
        filters: input.filters !== false,
        cardTones: layoutHexList(SCOPE, input.cardTones, `${path}.cardTones`),
      };
    }
  }
}

export function parseCollectionLayout(value: string): CollectionLayout {
  const root = parseLayoutDocument(SCOPE, value);
  if (!root) return DEFAULT_COLLECTION_LAYOUT;
  const modules = (root.modules as unknown[]).map(parseModule);
  const types = modules.map((module) => module.type);
  for (const type of ["breadcrumbs", "header", "products"] as const) {
    if (types.indexOf(type) !== types.lastIndexOf(type)) fail(`${type} may appear only once`);
  }
  if (!types.includes("products")) fail("products is required on every collection page");
  if (!types.includes("header")) fail("header is required so the page has its h1");
  return { version: 1, modules };
}
