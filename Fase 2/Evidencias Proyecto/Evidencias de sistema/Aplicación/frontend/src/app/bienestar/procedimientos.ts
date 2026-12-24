import { Component, input, output, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Panel } from './api';

interface Registro {
  id?: number;
  tipo: string;
  nombre: string;
  fecha: string;
  fechaControl?: string;
  veterinario?: string;
  clinica?: string;
  anestesia?: string;
  detalle?: string;
  recomendaciones?: string;
}
export function validar(r: Registro) {
  if (!r.nombre.trim() || !r.fecha) throw Error('Indica nombre y fecha.');
  if (r.fechaControl && r.fechaControl <= r.fecha)
    throw Error('El control debe ser posterior al procedimiento.');
}
@Component({
  selector: 'app-procedimientos',
  imports: [FormsModule],
  templateUrl: './procedimientos.html',
})
export class ProcedimientosComponent extends Panel implements OnInit {
  mascota = input.required<number>();
  guardado = output();
  ngOnInit() {
    this.run(() => this.load());
  }
  lista = signal<Registro[]>([]);
  form?: Registro;
  async load() {
    this.lista.set(await this.api.get<Registro[]>('procedimientos/mascota/' + this.mascota()));
  }
  edit(r?: Registro) {
    this.error.set('');
    this.message.set('');
    this.form = r
      ? { ...r, fecha: r.fecha.slice(0, 10), fechaControl: r.fechaControl?.slice(0, 10) || '' }
      : { nombre: '', tipo: 'procedimiento', fecha: '' };
  }
  save(r: Registro) {
    this.run(async () => {
      validar(r);
      await this.api.save('procedimientos', { ...r, mascotaId: this.mascota() }, r.id);
      this.form = undefined;
      this.guardado.emit();
      await this.load();
    }, 'Procedimiento guardado.');
  }
}
