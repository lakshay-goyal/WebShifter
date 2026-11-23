from collections.abc import Callable
from typing import Generic, TypeVar

Provider = TypeVar("Provider")


class NamedProviderBuilderRegistry(Generic[Provider]):
    def __init__(self):
        self._builders: dict[str, Callable[..., Provider]] = {}

    def register_provider_builder(self, name: str, builder: Callable[..., Provider]) -> None:
        if not name or name in self._builders:
            raise ValueError(f"Provider name is empty or already registered: {name}")
        self._builders[name] = builder

    def build_registered_provider(self, name: str, configuration) -> Provider:
        if name not in self._builders:
            raise ValueError(f"Unknown provider: {name}; registered: {sorted(self._builders)}")
        return self._builders[name](configuration)
