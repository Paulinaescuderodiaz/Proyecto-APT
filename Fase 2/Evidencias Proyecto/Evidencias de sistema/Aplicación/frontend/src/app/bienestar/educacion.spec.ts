import { it, expect } from 'vitest';

import { consulta } from './educacion';
it('omite los filtros vacíos que rechaza la API y pagina la biblioteca', () => {
  const p = new URLSearchParams(consulta('A & B', '', 'gato', 2));
  expect(p.has('categoria')).toBe(false);
  expect(p.get('pagina')).toBe('2');
  expect(p.get('q')).toBe('A & B');
  expect(p.get('especie')).toBe('gato');
});
import { validarTexto } from './educacion';
it('valida la longitud mínima real del texto del borrador', () => {
  const t = {
    titulo: 'Cuidados',
    resumen: 'Una introducción',
    contenido: 'a'.repeat(50),
    categoria: 'otro',
    especie: 'todas',
  };
  expect(() => validarTexto(t)).not.toThrow();
  expect(() => validarTexto({ ...t, contenido: ' '.repeat(50) })).toThrow(/Contenido/);
});
