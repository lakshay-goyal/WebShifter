"""Deterministic 1000x1500 (2:3) Pin creatives rendered from the merchant's own product photo.

The renderer only frames the merchant photograph: it pads or crops to 2:3 and can add a
brand-coloured band with the verified product title and brand name. It never synthesizes
product imagery or adds claims. Identical source bytes and settings give identical output
bytes for a given Pillow version, so the creative digest is a stable approval identity.
"""

import hashlib
import io
import time
from dataclasses import dataclass
from pathlib import Path
from textwrap import wrap
from urllib.parse import urlsplit

import httpx
from PIL import Image, ImageDraw, ImageFont, ImageOps

from pinterest_agent.domain_models.merchant_catalog_models import (
    MerchantProfile,
    ProductRecord,
    validate_public_https_url,
)

PIN_WIDTH, PIN_HEIGHT = 1000, 1500
MAX_SOURCE_BYTES = 15_000_000
MAX_SOURCE_PIXELS = 40_000_000


@dataclass(frozen=True)
class RenderedPinCreative:
    relative_path: str
    sha256: str
    width: int = PIN_WIDTH
    height: int = PIN_HEIGHT


class HttpsProductImageFetcher:
    """Bounded GET of an allow-listed public HTTPS product image; redirects are refused."""

    def __init__(self, http_client: httpx.Client | None = None):
        self.http_client = http_client

    def fetch_product_image(self, url: str, allowed_hosts: set[str]) -> bytes:
        validate_public_https_url(url)
        if urlsplit(url).hostname not in allowed_hosts:
            raise ValueError("Image host is not merchant-approved")
        client = self.http_client or httpx.Client(timeout=10, follow_redirects=False)
        try:
            with client.stream("GET", url, follow_redirects=False) as response:
                if response.status_code != 200:
                    raise ValueError(f"Product image unavailable (HTTP {response.status_code})")
                if not response.headers.get("content-type", "").startswith("image/"):
                    raise ValueError("Product image response is not an image")
                body = bytearray()
                for chunk in response.iter_bytes():
                    body.extend(chunk)
                    if len(body) > MAX_SOURCE_BYTES:
                        raise ValueError("Product image exceeds the 15 MB creative limit")
                return bytes(body)
        except httpx.HTTPError:
            raise ValueError("Product image request failed") from None
        finally:
            if self.http_client is None:
                client.close()


def _hex_to_rgb(value: str) -> tuple[int, int, int]:
    return tuple(int(value[index : index + 2], 16) for index in (1, 3, 5))


def _readable_text_colour(background: tuple[int, int, int]) -> tuple[int, int, int]:
    red, green, blue = (channel / 255 for channel in background)
    luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue
    return (20, 20, 20) if luminance > 0.55 else (255, 255, 255)


def _load_font(size: int):
    try:
        return ImageFont.load_default(size=size)
    except (TypeError, OSError):  # Pillow without FreeType: fixed bitmap font.
        return ImageFont.load_default()


class PillowPinCreativeRenderer:
    BACKGROUND = (250, 248, 243)
    BAND_HEIGHT = 300

    def __init__(
        self,
        output_root: Path,
        image_fetcher=None,
        time_budget_seconds: float = 30,
        clock=time.monotonic,
    ):
        self.output_root = output_root
        self.image_fetcher = image_fetcher or HttpsProductImageFetcher()
        self._source_cache: dict[str, bytes] = {}
        # Bounded so a whole prepare (model budget + creatives) fits the plugins' 90s timeout;
        # products past the budget fall back to the source photo with a warning finding.
        self.time_budget_seconds = time_budget_seconds
        self.clock = clock
        self.started_at = None

    def render_product_creative(
        self, merchant: MerchantProfile, product: ProductRecord, variant: str, allowed_hosts
    ) -> RenderedPinCreative:
        if variant not in {"pad", "pad_title", "crop"}:
            raise ValueError("Unknown creative variant")
        if not product.image_url:
            raise ValueError("Creative requires a product image")
        if self.started_at is None:
            self.started_at = self.clock()
        if self.clock() - self.started_at > self.time_budget_seconds:
            raise ValueError("Creative rendering time budget for this run is exhausted")
        if product.image_url not in self._source_cache:
            self._source_cache[product.image_url] = self.image_fetcher.fetch_product_image(
                product.image_url, set(allowed_hosts)
            )
        encoded = self.compose_creative(
            self._source_cache[product.image_url], merchant, product, variant
        )
        digest = hashlib.sha256(encoded).hexdigest()
        relative = f"creatives/{product.product_id}-{variant}-{digest[:16]}.jpg"
        target = self.output_root / merchant.tenant_id / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        if (
            target.resolve().parent
            != (self.output_root / merchant.tenant_id / "creatives").resolve()
        ):
            raise ValueError("Creative path must stay in the tenant creative directory")
        target.write_bytes(encoded)
        return RenderedPinCreative(relative_path=relative, sha256=digest)

    def compose_creative(
        self, source_bytes: bytes, merchant: MerchantProfile, product: ProductRecord, variant: str
    ) -> bytes:
        Image.MAX_IMAGE_PIXELS = MAX_SOURCE_PIXELS
        try:
            with Image.open(io.BytesIO(source_bytes)) as opened:
                opened.load()
                photo = ImageOps.exif_transpose(opened).convert("RGB")
        except (OSError, Image.DecompressionBombError, ValueError):
            raise ValueError("Product image could not be decoded safely") from None
        canvas = Image.new("RGB", (PIN_WIDTH, PIN_HEIGHT), self.BACKGROUND)
        if variant == "crop":
            canvas.paste(
                ImageOps.fit(photo, (PIN_WIDTH, PIN_HEIGHT), Image.Resampling.LANCZOS), (0, 0)
            )
        else:
            area_height = PIN_HEIGHT - (self.BAND_HEIGHT if variant == "pad_title" else 0)
            fitted = ImageOps.contain(
                photo, (PIN_WIDTH - 80, area_height - 80), Image.Resampling.LANCZOS
            )
            canvas.paste(
                fitted,
                ((PIN_WIDTH - fitted.width) // 2, (area_height - fitted.height) // 2),
            )
        if variant == "pad_title":
            self._draw_title_band(canvas, merchant, product)
        output = io.BytesIO()
        canvas.save(output, format="JPEG", quality=90, optimize=False, progressive=False)
        return output.getvalue()

    def _draw_title_band(self, canvas, merchant: MerchantProfile, product: ProductRecord):
        band = _hex_to_rgb(merchant.brand_color)
        text = _readable_text_colour(band)
        draw = ImageDraw.Draw(canvas)
        top = PIN_HEIGHT - self.BAND_HEIGHT
        draw.rectangle((0, top, PIN_WIDTH, PIN_HEIGHT), fill=band)
        title_font, brand_font = _load_font(54), _load_font(34)
        for index, line in enumerate(wrap(product.title, width=28)[:2]):
            draw.text((60, top + 50 + index * 70), line, font=title_font, fill=text)
        draw.text((60, PIN_HEIGHT - 80), merchant.brand_name, font=brand_font, fill=text)
