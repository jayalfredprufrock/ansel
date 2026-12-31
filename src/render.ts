/**
 * What `<Img>` renders. The `/render` export is internal: it exists because `Img.astro` ships as
 * source and imports it by package path. `getImg` is public through the root export.
 */
import type { AnselImage } from "./index.ts";
import {
  WIDTHS,
  buildImageUrl,
  mimeType,
  outputSize,
  type Format,
  type Quality,
  type Ratio,
  type Width,
} from "./url.ts";

export type Placeholder = "blur" | "pixelated" | "color" | "none";

export interface ImgOptions {
  /** Crop to this aspect ratio, centered on the image's focal point. Default: the original's. */
  ratio?: Ratio | undefined;
  /** The `sizes` attribute: how wide the image is shown. Default: `100vw`. */
  sizes?: string | undefined;
  /** Default: `standard`. */
  quality?: Quality | undefined;
  /** Default: `blur`, or `none` for images with transparency. */
  placeholder?: Placeholder | undefined;
  /** Above-the-fold images: load eagerly with high priority instead of lazily. */
  priority?: boolean | undefined;
  /** Overrides the alt text from `images.ts` for this use. */
  alt?: string | undefined;
}

export interface ImgMarkup {
  placeholder: Placeholder;
  /** Data URI shown under the image while it loads. */
  placeholderSrc?: string;
  /** `<source>` elements, best format first. */
  sources: { type: string; srcset: string; sizes: string }[];
  img: {
    src: string;
    srcset: string;
    sizes: string;
    width: number;
    height: number;
    alt: string;
    loading: "eager" | "lazy";
    decoding: "async";
    fetchpriority?: "high";
  };
}

export interface GetImgOptions extends Pick<ImgOptions, "ratio" | "quality" | "alt"> {
  /** Requested width; the output is never wider than the original. Default: 1280. */
  width?: Width | undefined;
  /** `jpg` is the safest outside browsers; transparent areas become white. */
  format: Format;
}

/**
 * One size, crop and format of an image, for uses outside `<Img>`: link previews, structured
 * data, feeds. `src` is relative to the site's root; `new URL(src, site)` makes it absolute.
 */
export function getImg(image: AnselImage, options: GetImgOptions) {
  const { width = 1280, ratio, quality = "standard", format } = options;
  return {
    src: buildImageUrl({ hash: image.hash, name: image.slug, width, ratio, quality, format }),
    /** The actual output size. */
    ...outputSize({ width, ratio }, image),
    /** MIME type. */
    type: mimeType(format),
    alt: options.alt ?? image.alt ?? "",
  };
}

/** Width steps worth offering: every step up to the first that reaches the largest output. */
function usefulWidths(image: AnselImage, ratio: Ratio | undefined): Width[] {
  const largest = outputSize({ width: 2560, ratio }, image).width;
  const widths: Width[] = [];
  for (const width of WIDTHS) {
    widths.push(width);
    if (width >= largest) break;
  }
  return widths;
}

/** Everything `<Img>` renders, shared by the Astro and React components. */
export function imgMarkup(image: AnselImage, options: ImgOptions = {}): ImgMarkup {
  const { ratio, quality = "standard", priority = false } = options;
  const sizes = options.sizes ?? "100vw";
  const widths = usefulWidths(image, ratio);

  const srcset = (format: Format) =>
    widths
      .map((width) => {
        const variant = getImg(image, { width, ratio, quality, format });
        return `${variant.src} ${variant.width}w`;
      })
      .join(", ");

  // Fallback `src` for browsers without srcset support: a mid-size WebP.
  const fallbackWidth = widths.find((w) => w >= 960) ?? widths[widths.length - 1] ?? 960;
  const largest = outputSize({ width: widths[widths.length - 1] ?? 2560, ratio }, image);
  const placeholder = options.placeholder ?? (image.alpha ? "none" : "blur");

  return {
    placeholder,
    ...(placeholder !== "none" && {
      placeholderSrc: placeholder === "color" ? colorDataUri(image.color) : image.preview,
    }),
    sources: [{ type: mimeType("avif"), srcset: srcset("avif"), sizes }],
    img: {
      src: getImg(image, { width: fallbackWidth, ratio, quality, format: "webp" }).src,
      srcset: srcset("webp"),
      sizes,
      width: largest.width,
      height: largest.height,
      alt: options.alt ?? image.alt ?? "",
      loading: priority ? "eager" : "lazy",
      decoding: "async",
      ...(priority && { fetchpriority: "high" as const }),
    },
  };
}

/** A 1×1 SVG in the image's dominant color. */
function colorDataUri(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1" fill="${color}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
