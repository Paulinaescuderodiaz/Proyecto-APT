import { expect, it } from 'vitest';

import { validar } from './dosis';
it.each(['interna', 'externa'])('comprueba fechas y peso de la dosis %s', (tipo) => {
  const d = { tipo, producto: 'Prueba', fechaAplicacion: '2026-01-01', aplicada: true };
  expect(() => validar(d)).not.toThrow();
  expect(() => validar({ ...d, fechaProximaDosis: d.fechaAplicacion })).toThrow(/posterior/);
  expect(() => validar({ ...d, pesoKg: 201 })).toThrow(/Peso/);
});
