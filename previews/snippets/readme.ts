// A token is a spec, never a hex.
interface Token {
  readonly name: string;
  readonly target: number; // WCAG ratio
}

export function resolve(token: Token, bg = '#FAF9F5') {
  const L = solveLightness({ h: 38.8, C: 0.131, against: bg });
  if (L === undefined) throw new Error(`no fit: ${token.name}`);
  const color = { L, C: 0.131, h: 38.8 };
  this.cache.set(token.name, color);
  return quantize(color, 4.5);
}
