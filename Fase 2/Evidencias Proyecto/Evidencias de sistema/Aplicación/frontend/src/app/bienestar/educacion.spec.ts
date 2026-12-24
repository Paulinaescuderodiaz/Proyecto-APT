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
import { puedeRevisar } from './educacion';
it('impide la autorrevisión y exige estado en revisión y rol docente', () => {
  const p = { id: 1, nombre: 'Test', rol: 'docente' as const, email: 'test@example.com' };
  const a = { estado: 'en_revision', autor: { id: 2, nombre: 'Autor' } };
  expect(puedeRevisar(p, a)).toBe(true);
  expect(puedeRevisar({ ...p, id: 2 }, a)).toBe(false);
  expect(puedeRevisar({ ...p, rol: 'estudiante' }, a)).toBe(false);
  expect(puedeRevisar(p, { ...a, estado: 'publicado' })).toBe(false);
});
