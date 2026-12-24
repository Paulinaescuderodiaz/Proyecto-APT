import { Component, input, output, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Panel } from './api';

interface Dosis {
  id?: number;
  tipo: string;
  producto: string;
  aplicada: boolean;
  fechaAplicacion: string;
  fechaProximaDosis?: string;
  dosis?: string;
  pesoKg?: number;
  notas?: string;
}
interface Plan {
  estado: string;
  proximaFecha?: string;
  origenProxima: string;
  recomendacion: string;
}
interface Datos {
  plan: { interna: Plan; externa: Plan; aviso: string };
  historial: Dosis[];
}
export function validar(d: Dosis) {
  if (!d.producto.trim() || !d.fechaAplicacion) throw Error('Indica el producto y la fecha.');
  if (d.pesoKg != null && !(d.pesoKg > 0 && d.pesoKg <= 200)) throw Error('Peso no válido.');
  if (d.fechaProximaDosis && d.fechaProximaDosis <= d.fechaAplicacion)
    throw Error('La próxima dosis debe ser posterior a la aplicación.');
}
@Component({ selector: 'app-dosis', imports: [FormsModule], templateUrl: './dosis.html' })
export class DosisComponent extends Panel implements OnInit {
  mascota = input.required<number>();
  guardado = output();
  ngOnInit() {
    this.run(() => this.load());
  }
  tipos = ['interna', 'externa'] as const;
  data = signal<Datos | null>(null);
  form?: Dosis;
  async load() {
    this.data.set(
      (
        await this.api.get<{ desparasitacion: Datos }>(
          'fichas/mascota/' + this.mascota() + '?pestana=desparasitacion',
        )
      ).desparasitacion,
    );
  }
  edit(d?: Dosis) {
    this.error.set('');
    this.message.set('');
    this.form = d
      ? {
          ...d,
          fechaAplicacion: d.fechaAplicacion.slice(0, 10),
          fechaProximaDosis: d.fechaProximaDosis?.slice(0, 10) || '',
        }
      : { tipo: 'interna', producto: '', aplicada: true, fechaAplicacion: '' };
  }
  save(d: Dosis) {
    this.run(async () => {
      validar(d);
      await this.api.save('desparasitaciones', { ...d, mascotaId: this.mascota() }, d.id);
      this.form = undefined;
      this.guardado.emit();
      await this.load();
    }, 'Dosis guardada.');
  }
}
