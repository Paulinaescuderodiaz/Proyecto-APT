import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent } from '@ionic/angular';
import { Panel } from './api';


import type { Clinica } from './clinicas';
interface Mascota {
  id: number;
  nombre: string;
}
interface Cita {
  id?: number;
  mascotaId: number | null;
  mascota?: Mascota;
  clinicaId: number | null;
  clinica?: Clinica;
  titulo: string;
  fechaHora: string;
  tipo: string;
  estado: string;
  lugar?: string;
  veterinario?: string;
  notas?: string;
  avisoHorasAntes: number;
}
interface Mes {
  total: number;
  dias: { fecha: string; citas: Cita[] }[];
}
const reloj = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Santiago',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
export function local(iso: string) {
  return reloj.format(new Date(iso)).replace(' ', 'T');
}
// Santiago alterna entre UTC-3 y UTC-4. Comprobar la conversión inversa evita inventar horas durante el cambio de horario.
export function instante(valor: string) {
  for (const offset of ['-03:00', '-04:00']) {
    const fecha = new Date(valor + offset);
    if (Number.isFinite(fecha.valueOf()) && local(fecha.toISOString()) === valor)
      return fecha.toISOString();
  }
  throw Error('La hora indicada no existe en Santiago. Elige otra.');
}
export function dias(mes: string) {
  const inicio = new Date(mes + '-01T00:00:00Z');
  const cantidad = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 1, 0)).getUTCDate();
  return Array.from({ length: cantidad }, (_, i) => mes + '-' + String(i + 1).padStart(2, '0'));
}
@Component({ selector: 'app-agenda', imports: [IonContent, FormsModule], templateUrl: './agenda.html' })
export class AgendaPage extends Panel {
  local = local;
  mes = local(new Date().toISOString()).slice(0, 7);
  dia = '';
  fechas = dias(this.mes);
  private totales = computed(() => new Map(this.data().dias.map(d => [d.fecha, d.citas.length])));
  data = signal<Mes>({ total: 0, dias: [] });
  mascotas = signal<Mascota[]>([]);
  clinicas = signal<Clinica[]>([]);
  form?: Cita;
  original = '';
  filtro = 0;
  ionViewWillEnter() {
    this.form = undefined;
    this.dia = '';
    this.filtro = 0;
    this.data.set({ total: 0, dias: [] });
    this.mascotas.set([]);
    this.run(async () => {
      const [pets, clinicas] = await Promise.all([
        this.api.get<Mascota[]>('mascotas'),
        this.api.get<Clinica[]>('clinicas'),
      ]);
      this.mascotas.set(pets);
      this.clinicas.set(clinicas);
      await this.load();
    });
  }
  async load() {
    this.fechas = dias(this.mes);
    this.data.set(
      await this.api.get<Mes>(
        'citas/calendario?mes=' + this.mes + (this.filtro ? '&mascotaId=' + this.filtro : ''),
      ),
    );
  }
  get nombreMes() {
    return new Date(this.mes + '-01T00:00:00Z').toLocaleDateString('es-CL', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
  get inicio() {
    return ((new Date(this.mes + '-01T00:00:00Z').getUTCDay() + 6) % 7) + 1;
  }
  cantidad(d: string) {
    return this.totales().get(d) ?? 0;
  }
  mover(delta: number) {
    this.run(async () => {
      const fecha = new Date(this.mes + '-01T00:00:00Z');
      fecha.setUTCMonth(fecha.getUTCMonth() + delta);
      this.mes = fecha.toISOString().slice(0, 7);
      this.dia = '';
      this.data.set({ total: 0, dias: [] });
      await this.load();
    });
  }
  editar(c?: Cita) {
    this.error.set('');
    this.message.set('');
    this.original = c?.fechaHora || '';
    this.form = c
      ? { ...c, fechaHora: local(c.fechaHora) }
      : {
          mascotaId: this.filtro || this.mascotas()[0]?.id || null,
          clinicaId: null,
          titulo: '',
          tipo: 'consulta',
          fechaHora: this.dia ? this.dia + 'T10:00' : '',
          avisoHorasAntes: 24,
          estado: 'programada',
        };
  }
  guardar(c: Cita) {
    this.run(async () => {
      if (!c.titulo.trim() || !c.mascotaId) throw Error('Indica mascota y título.');
      const fechaHora =
        this.original && local(this.original) === c.fechaHora ? this.original : instante(c.fechaHora);
      if (fechaHora !== this.original && Date.parse(fechaHora) <= Date.now())
        throw Error('Elige una fecha futura.');
      const { titulo, tipo, estado, mascotaId, clinicaId, lugar, notas, veterinario, avisoHorasAntes } =
        c;
      await this.api.save(
        'citas',
        {
          titulo,
          tipo,
          estado,
          mascotaId,
          clinicaId: c.id && clinicaId === c.clinica?.id ? undefined : clinicaId,
          lugar,
          notas,
          veterinario,
          avisoHorasAntes,
          fechaHora,
        },
        c.id,
      );
      this.form = undefined;
      this.mes = c.fechaHora.slice(0, 7);
      this.dia = '';
      this.filtro = 0;
      await this.load();
    }, 'Cita guardada.');
  }
}
