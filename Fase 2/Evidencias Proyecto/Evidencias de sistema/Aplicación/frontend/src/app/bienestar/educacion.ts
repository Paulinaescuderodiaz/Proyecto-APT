import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent } from '@ionic/angular';
import { Panel } from './api';
import { PerfilUsuario } from '../services/auth.service';

interface Texto {
  titulo: string;
  contenido: string;
  resumen: string;
  categoria: string;
  especie: string;
}
interface Articulo extends Texto {
  id: number;
  autor: { id: number; nombre: string };
  estado: string;
  motivoRechazo?: string;
  aviso: string;
  portada?: string;
}
interface Pagina {
  total: number;
  articulos: Articulo[];
  aviso: string;
}
export function consulta(q: string, categoria: string, especie: string, pagina: number) {
  const params = new URLSearchParams({ q: q.trim(), pagina: String(pagina), limite: '9' });
  if (categoria) params.set('categoria', categoria);
  if (especie) params.set('especie', especie);
  return params.toString();
}
@Component({
  selector: 'ph-educacion',
  imports: [IonContent, FormsModule],
  templateUrl: './educacion.html',
})
export class EducacionPage extends Panel {
  categorias = {
    vacunas: 'Vacunas',
    nutricion: 'Nutrición',
    desparasitacion: 'Desparasitación',
    higiene: 'Higiene',
    comportamiento: 'Comportamiento',
    primeros_auxilios: 'Primeros auxilios',
    tenencia_responsable: 'Tenencia responsable',
    otro: 'Otro',
  } as Record<string, string>;
  claves = Object.keys(this.categorias);
  especies = ['todas', 'perro', 'gato', 'otra'];
  q = '';
  categoria = '';
  especie = '';
  pagina = 1;
  total = 0;
  aviso = '';
  perfil = signal<PerfilUsuario | null>(null);
  lista = signal<Articulo[]>([]);
  detalle = signal<Articulo | null>(null);
  imagen = signal('');
  ionViewWillEnter() {
    this.volver();
    this.perfil.set(null);
    this.lista.set([]);
    this.run(async () => {
      this.perfil.set(await this.api.get<PerfilUsuario>('auth/perfil'));
      await this.load();
    });
  }
  ionViewWillLeave() {
    this.volver();
    this.lista.set([]);
    this.perfil.set(null);
  }
  ngOnDestroy() {
    this.volver();
  }
  volver() {
    if (this.imagen()) URL.revokeObjectURL(this.imagen());
    this.imagen.set('');
    this.detalle.set(null);
    this.error.set('');
    this.message.set('');
  }
  async load(n = 1) {
    const res = await this.api.get<Pagina>(
      'articulos?' + consulta(this.q, this.categoria, this.especie, n),
    );
    this.lista.set(res.articulos);
    this.aviso = res.aviso;
    this.pagina = n;
    this.total = res.total;
  }
  buscar(n = 1) {
    this.run(() => this.load(n));
  }
  abrir(id: number) {
    this.run(async () => {
      const art = await this.api.get<Articulo>('articulos/' + id);
      this.detalle.set(art);
      if (art.portada) {
        const blob = await this.api.image('articulos/' + id + '/portada');
        if (this.detalle() === art) this.imagen.set(URL.createObjectURL(blob));
      }
    });
  }
}
