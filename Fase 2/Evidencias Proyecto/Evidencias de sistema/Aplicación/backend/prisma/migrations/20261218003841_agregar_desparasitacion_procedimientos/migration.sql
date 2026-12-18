-- CreateTable
CREATE TABLE "Desparasitacion" (
    "id" SERIAL NOT NULL,
    "mascotaId" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "producto" TEXT NOT NULL,
    "dosis" TEXT,
    "pesoKg" DOUBLE PRECISION,
    "fechaAplicacion" TIMESTAMP(3) NOT NULL,
    "fechaProximaDosis" TIMESTAMP(3),
    "aplicada" BOOLEAN NOT NULL DEFAULT false,
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Desparasitacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Procedimiento" (
    "id" SERIAL NOT NULL,
    "mascotaId" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "veterinario" TEXT,
    "clinica" TEXT,
    "detalle" TEXT,
    "anestesia" TEXT,
    "recomendaciones" TEXT,
    "fechaControl" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Procedimiento_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Desparasitacion" ADD CONSTRAINT "Desparasitacion_mascotaId_fkey" FOREIGN KEY ("mascotaId") REFERENCES "Mascota"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Procedimiento" ADD CONSTRAINT "Procedimiento_mascotaId_fkey" FOREIGN KEY ("mascotaId") REFERENCES "Mascota"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
