import { Component, input, signal, OnChanges } from '@angular/core';
import { Panel } from './api';
interface Resumen {
  conteos: { consultas: number; vacunas: number; procedimientos: number; desparasitaciones: number };
  ultimaConsulta?: { diagnostico: string; fecha: string };
  proximaVacuna?: { nombre: string; fecha: string };
  proximaCita?: { titulo: string; fechaHora: string };
}
@Component({
  selector: 'app-resumen',
  template: ` <section class="ph panel">
    <h2>Ficha clínica</h2>
    @if (error()) {
      <p role="alert">{{ error() }}</p>
      <button (click)="ngOnChanges()">Reintentar</button>
    }
    @if (busy()) {
      <p role="status">Consultando ficha…</p>
    }
    @if (data(); as r) {
      <div class="stats">
        <span>{{ r.conteos.consultas }} consultas</span><span>{{ r.conteos.vacunas }} vacunas</span>
        <span>{{ r.conteos.desparasitaciones }} desparasitaciones</span
        ><span>{{ r.conteos.procedimientos }} procedimientos</span>
      </div>
      @if (r.ultimaConsulta; as c) {
        <p>Última consulta · {{ c.fecha.slice(0, 10) }} · {{ c.diagnostico }}</p>
      }
      @if (r.proximaVacuna; as v) {
        <p>Próxima vacuna · {{ v.fecha.slice(0, 10) }} · {{ v.nombre }}</p>
      }
      @if (r.proximaCita; as c) {
        <p>Próxima cita · {{ hora(c.fechaHora) }} · {{ c.titulo }}</p>
      }
    }
  </section>`,
})
export class ResumenComponent extends Panel implements OnChanges {
  revision = input(0);
  mascota = input.required<number>();
  data = signal<Resumen | null>(null);
  hora = (iso: string) => new Date(iso).toLocaleString('es-CL', { timeZone: 'America/Santiago' });
  ngOnChanges() {
    this.data.set(null);
    this.run(async () => {
      this.data.set(
        (
          await this.api.get<{ resumen: Resumen }>(
            'fichas/mascota/' + this.mascota() + '?pestana=resumen',
          )
        ).resumen,
      );
    });
  }
}
