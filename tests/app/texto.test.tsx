// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { Almacen } from '../../src/app/datos/almacen';
import { ESTADO_INICIAL, type EstadoApp } from '../../src/app/datos/estado';
import { minuscula, normalizar, num } from '../../src/app/datos/texto';
import { ProveedorApp } from '../../src/app/estado/contexto';
import type { Motor } from '../../src/app/motor/motor';
import { Despensa } from '../../src/app/pantallas/Despensa';
import { Precios } from '../../src/app/pantallas/Precios';
import { catalogo } from '../fixtures/catalogo';

afterEach(cleanup);

it('normalizar quita tildes, espacios de los extremos y mayúsculas', () => {
  expect(normalizar('  Plátano Ñoño ')).toBe('platano nono');
});

it('num: coma decimal y como mucho dos decimales', () => {
  expect(num(1.5)).toBe('1,5');
  expect(num(2)).toBe('2');
  expect(num(0.333333)).toBe('0,33');
  expect(num(1234.5)).toBe('1234,5');
});

it('minuscula pasa solo la primera letra a minúscula', () => {
  expect(minuscula('Lunes')).toBe('lunes');
  expect(minuscula('DOMINGO')).toBe('dOMINGO');
  expect(minuscula('')).toBe('');
});

function pantalla(ui: React.ReactNode) {
  const motor: Motor = { generar: async () => ({ ok: false, motivo: 'error', detalle: 'x' }), comparar: async () => [], cerrar() {} };
  const escribir = vi.fn(async (_: EstadoApp) => {});
  const almacen: Almacen = { leer: async () => undefined, escribir, borrar: async () => {} };
  const inicial: EstadoApp = { ...structuredClone(ESTADO_INICIAL), asistenteHecho: true };
  render(<ProveedorApp motor={motor} almacen={almacen} cat={catalogo} hoy="2026-12-06" inicial={inicial}>{ui}</ProveedorApp>);
  return { escribir, u: userEvent.setup() };
}

// Comportamiento, no código fuente: las dos pantallas casan lo escrito con el nombre del ingrediente sin tildes, sin mayúsculas y sin espacios de más.
it('Despensa: «  platano » añade el Plátano', async () => {
  const { escribir, u } = pantalla(<Despensa onVolver={() => {}} />);
  await u.type(screen.getByRole('combobox', { name: 'Ingrediente' }), '  platano ');
  await u.type(screen.getByRole('textbox', { name: 'Cantidad (g)' }), '200');
  await u.click(screen.getByRole('button', { name: 'Añadir' }));
  expect(escribir.mock.lastCall?.[0].despensa).toEqual({ platano: 200 });
});

it('Precios: «CALABACIN» encuentra el Calabacín y enseña sus súpers', async () => {
  const { u } = pantalla(<Precios onVolver={() => {}} />);
  await u.type(screen.getByRole('combobox', { name: 'Ingrediente' }), 'CALABACIN');
  expect(screen.getByRole('heading', { level: 3, name: 'Aldi' })).toBeTruthy();
});
