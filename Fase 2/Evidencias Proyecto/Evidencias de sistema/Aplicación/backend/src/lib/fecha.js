// JavaScript normaliza silenciosamente fechas como el 31 de abril.
// Comprobar primero el día civil evita registrar otro día sin avisar.
function aFecha(valor) {
  if (valor instanceof Date) return Number.isFinite(valor.getTime()) ? valor : null;
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(valor)) return null;
  const dia = valor.slice(0, 10);
  const civil = new Date(dia);
  if (!Number.isFinite(civil.getTime()) || civil.toISOString().slice(0, 10) !== dia) return null;
  const fecha = new Date(valor);
  return Number.isFinite(fecha.getTime()) ? fecha : null;
}

module.exports = { aFecha };
