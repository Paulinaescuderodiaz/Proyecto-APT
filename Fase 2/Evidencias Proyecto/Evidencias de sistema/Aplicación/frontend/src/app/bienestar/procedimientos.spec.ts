import { expect, it } from 'vitest';

import { validar } from './procedimientos';
it.each(['procedimiento', 'cirugia'])('valida control de %s', (tipo) => {
  const r = { tipo, nombre: 'Revisión', fecha: '2026-04-01' };
  expect(() => validar({ ...r, fechaControl: '2026-04-02' })).not.toThrow();
  expect(() => validar({ ...r, fechaControl: r.fecha })).toThrow(/posterior/);
});
