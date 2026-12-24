import { expect, it } from 'vitest';
import { autor } from './roles';
it('reserva la autoría para estudiantes y docentes', () => {
  const p = { id: 2, nombre: 'Ana', email: 'ana@example.com' };
  expect(autor(p)).toBe(false);
  expect(autor({ ...p, rol: 'tutor' })).toBe(false);
  expect(autor({ ...p, rol: 'estudiante' })).toBe(true);
  expect(autor({ ...p, rol: 'docente' })).toBe(true);
});
