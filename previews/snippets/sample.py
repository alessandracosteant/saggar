from dataclasses import dataclass
import math

@dataclass(frozen=True)
class Oklch:
    """Lightness, chroma, hue."""
    L: float
    C: float
    h: float = 0.0

def contrast(y1: float, y2: float) -> float:
    hi, lo = max(y1, y2), min(y1, y2)
    return (hi + 0.05) / (lo + 0.05)  # WCAG 2.x

if __name__ == "__main__":
    print(f"{contrast(0.9467, 0.2863):.2f}", math.pi, None, True)
