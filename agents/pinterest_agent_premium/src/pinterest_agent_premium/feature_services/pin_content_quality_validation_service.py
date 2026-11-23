"""Validate publication media and destinations against current verified product facts."""

from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


class PinContentQualityValidationService:
    @staticmethod
    def _normalize_product_destination(url: str) -> str:
        parsed = urlsplit(url)
        query = urlencode(
            sorted(
                (key, value) for key, value in parse_qsl(parsed.query) if not key.startswith("utm_")
            )
        )
        return urlunsplit(parsed._replace(query=query, fragment=""))

    def validate_pin_against_verified_product(self, draft, product) -> None:
        if draft.product_id != product.product_id:
            raise ValueError("Pin refers to another product")
        if product.title not in draft.title:
            raise ValueError("Pin title must identify the verified product")
        if draft.image_url != product.image_url:
            raise ValueError("Pin image differs from the verified merchant photograph")
        if self._normalize_product_destination(
            draft.destination_url
        ) != self._normalize_product_destination(product.product_url):
            raise ValueError("Pin destination differs from the verified product landing page")
        if not draft.description.strip() or not draft.alt_text.strip():
            raise ValueError("Pin description and image alt text are required")
