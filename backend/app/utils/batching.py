from typing import Iterable, Iterator, Sequence, TypeVar

T = TypeVar("T")
ANON = "Deleted account"        # replaces names on shared records when someone deletes their account


def chunked(items: Sequence[T], size: int) -> Iterator[Sequence[T]]:
    """Firestore batches hold at most 500 writes; we use smaller chunks."""
    if size < 1:
        raise ValueError("size must be at least 1")
    for i in range(0, len(items), size):
        yield items[i:i + size]
