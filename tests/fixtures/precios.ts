import type { PrecioLector } from '../../src/core/types';
import { eurosPorProducto } from './catalogo';

// Un precio por producto del fixture, todos del 2026-12-01 salvo uno antiguo (2026-11-01).
export const PRODUCTO_ANTIGUO = 'alcampo-arroz-1000';

export const precios: PrecioLector[] = Object.entries(eurosPorProducto).map(([producto, euros]) => ({
  producto, euros, fecha: producto === PRODUCTO_ANTIGUO ? '2026-11-01' : '2026-12-01',
}));
