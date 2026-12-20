-- CreateTable
CREATE TABLE "Cita" (
    "id" SERIAL NOT NULL,
    "mascotaId" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'consulta',
    "titulo" TEXT NOT NULL,
    "fechaHora" TIMESTAMP(3) NOT NULL,
    "lugar" TEXT,
    "veterinario" TEXT,
    "notas" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'programada',
    "avisoHorasAntes" INTEGER NOT NULL DEFAULT 24,
    "avisoEnviado" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cita_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Cita_fechaHora_idx" ON "Cita"("fechaHora");

-- AddForeignKey
ALTER TABLE "Cita" ADD CONSTRAINT "Cita_mascotaId_fkey" FOREIGN KEY ("mascotaId") REFERENCES "Mascota"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

