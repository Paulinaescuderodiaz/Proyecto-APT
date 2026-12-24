import { it, expect } from 'vitest';

import { consulta } from './educacion';
it('omite los filtros vacíos que rechaza la API y pagina la biblioteca', () => {
  const p = new URLSearchParams(consulta('A & B', '', 'gato', 2));
  expect(p.has('categoria')).toBe(false);
  expect(p.get('pagina')).toBe('2');
  expect(p.get('q')).toBe('A & B');
  expect(p.get('especie')).toBe('gato');
});
