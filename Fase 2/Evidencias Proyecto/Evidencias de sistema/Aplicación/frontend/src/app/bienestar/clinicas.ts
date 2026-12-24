import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent } from '@ionic/angular';
import { Panel } from './api';
import { PerfilUsuario } from '../services/auth.service';

export interface Clinica {
  id?: number;
  nombre: string;
  comuna?: string;
  telefono?: string;
  direccion?: string;
}
export function filtro(q: string, comuna: string) {
  return new URLSearchParams({ q: q.trim(), comuna: comuna.trim() }).toString();
}
@Component({
  selector: 'app-clinicas',
  imports: [IonContent, FormsModule],
  templateUrl: './clinicas.html',
})
export class ClinicasPage extends Panel {
  q = '';
  comuna = '';
  docente = signal(false);
  lista = signal<Clinica[]>([]);
  form?: Clinica;
  ionViewWillEnter() {
    this.docente.set(false);
    this.form = undefined;
    this.run(async () => {
      this.docente.set((await this.api.get<PerfilUsuario>('auth/perfil')).rol === 'docente');
      await this.load();
    });
  }
  async load() {
    this.lista.set(await this.api.get<Clinica[]>('clinicas?' + filtro(this.q, this.comuna)));
  }
  buscar() {
    this.run(() => this.load());
  }
  editar(c: Clinica = { nombre: '' }) {
    this.form = { ...c };
    this.error.set('');
    this.message.set('');
  }
  guardar(c: Clinica, activa = true) {
    if (!activa && !confirm('¿Retirar ' + c.nombre + ' del catálogo?')) return;
    this.run(
      async () => {
        if (!c.nombre.trim()) throw Error('Escribe el nombre de la clínica.');
        await this.api.save('clinicas', activa ? c : { activa: false }, c.id);
        this.form = undefined;
        this.q = this.comuna = '';
        await this.load();
      },
      activa ? 'Clínica guardada.' : 'Clínica retirada.',
    );
  }
}
