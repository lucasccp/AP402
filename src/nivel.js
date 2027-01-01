// aparelho de toque ou tela pequena: texturas menores e renderização direta
const q = new URLSearchParams(location.search);
export const MOVEL = q.has('movel') || (!q.has('pc') && (matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches));
