-- AlterTable
ALTER TABLE "Mascota" ADD COLUMN     "fechaMicrochip" TIMESTAMP(3),
ADD COLUMN     "microchip" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Mascota_microchip_key" ON "Mascota"("microchip");

