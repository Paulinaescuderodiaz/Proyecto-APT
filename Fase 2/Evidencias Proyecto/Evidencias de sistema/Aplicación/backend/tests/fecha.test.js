const { aFecha } = require("../src/lib/fecha");

test.each(["2025-02-29", "2026-04-31T01:00:00Z", 123, "", "2026-13-01"])(
  "no normaliza entradas inválidas de la ficha y la agenda (%j)", valor => expect(aFecha(valor)).toBeNull()
);
test("conserva el día bisiesto y el desplazamiento de una cita", () => {
  expect(aFecha("2024-02-29").getUTCDate()).toBe(29);
  expect(aFecha("2026-03-01T23:30:00-03:00").toISOString()).toBe("2026-03-02T02:30:00.000Z");
});
