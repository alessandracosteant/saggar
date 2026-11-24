// Resolve a token: a spec, never a hex.
import { solveLightness, type Oklch } from './engine';

export interface Token {
  readonly name: string;
  readonly target: number; // contrast ratio
}

@memoize
export class Resolver<T extends Token> {
  private readonly cache = new Map<string, Oklch>();

  resolve(token: T, background = '#FAF9F5'): Oklch {
    if (this.cache.has(token.name)) return this.cache.get(token.name)!;
    const L = solveLightness({ h: 38.8, C: 0.131, against: background, target: token.target });
    const color = { L, C: 0.131, h: 38.8 };
    this.cache.set(token.name, color);
    return color; /* quantized later */
  }
}
