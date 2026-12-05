import { afterEach, describe, expect, it, vi } from 'vitest';
import { pedirBytes, pedirReal } from '../../scripts/precios/red';

afterEach(() => vi.unstubAllGlobals());

describe('red: solo https y hosts del lector', () => {
  it.each([
    'https://evil.example/robots.txt',
    'http://www.aldi.es/robots.txt',
    'https://www.aldi.es.evil.example/x',
    'no es una url',
  ])('rechaza %s sin hacer la petición', async (url) => {
    const fetchFalso = vi.fn();
    vi.stubGlobal('fetch', fetchFalso);
    await expect(pedirReal(url)).rejects.toThrow();
    await expect(pedirBytes(url)).rejects.toThrow();
    expect(fetchFalso).not.toHaveBeenCalled();
  });
});
