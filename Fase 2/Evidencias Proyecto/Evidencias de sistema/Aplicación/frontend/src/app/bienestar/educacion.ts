import { autor } from './roles';
import { Component, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent } from '@ionic/angular';
import { Panel } from './api';
import { PerfilUsuario } from '../services/auth.service';

export function validarTexto(t: Texto) {
  for (const [valor, min, max, etiqueta] of [
    [t.titulo, 5, 150, 'Título'],
    [t.resumen, 10, 300, 'Resumen'],
    [t.contenido, 50, 10000, 'Contenido'],
  ] as const)
    if (valor.trim().length < min || valor.length > max)
      throw Error(etiqueta + ' requiere entre ' + min + ' y ' + max + ' caracteres.');
}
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
  selector: 'app-educacion',
  imports: [IonContent, FormsModule],
  templateUrl: './educacion.html',
})
export class EducacionPage extends Panel implements OnDestroy {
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
  autor = autor;
  vista = 'Biblioteca';
  borrador?: Texto & { id?: number };
  archivo?: File;
  cambiar(v: string) {
    this.run(async () => {
      this.volver();
      this.vista = v;
      this.lista.set([]);
      await this.load();
    });
  }
  editar(a?: Articulo) {
    this.volver();
    this.borrador = a
      ? {
          id: a.id,
          titulo: a.titulo,
          resumen: a.resumen,
          contenido: a.contenido,
          categoria: a.categoria,
          especie: a.especie,
        }
      : { titulo: '', resumen: '', contenido: '', categoria: 'otro', especie: 'todas' };
  }
  guardar() {
    const b = this.borrador;
    if (!b) return;
    this.run(async () => {
      validarTexto(b);
      const archivo = this.archivo;
      if (
        archivo &&
        (archivo.size > 2097152 || !['image/png', 'image/jpeg', 'image/webp'].includes(archivo.type))
      )
        throw Error('Usa una imagen PNG, JPG o WebP de hasta 2 MB.');
      const { id, ...texto } = b;
      const creado = await this.api.save<{ id: number }>('articulos', texto, id);
      b.id = creado.id;
      if (archivo) {
        const form = new FormData();
        form.append('portada', archivo);
        try {
          await this.api.save('articulos/' + b.id + '/portada', form);
        } catch {
          throw Error(
            'Texto guardado. No se pudo subir la portada. Selecciona otra imagen o reintenta.',
          );
        }
      }
      this.volver();
      this.vista = 'Mis artículos';
      await this.load();
    }, 'Artículo guardado.');
  }
  enviar(a: Articulo) {
    this.run(async () => {
      await this.api.save('articulos/' + a.id + '/enviar', {});
      this.volver();
      await this.load();
    }, 'Enviado a revisión.');
  }
  motivo = '';
  puedeRevisar = puedeRevisar;
  revisar(a: Articulo, accion: 'aprobar' | 'rechazar') {
    if (accion === 'aprobar' && !confirm('¿Publicar este artículo para toda la comunidad?')) return;
    this.run(
      async () => {
        if (accion === 'rechazar' && this.motivo.trim().length < 10)
          throw Error('Explica las correcciones en al menos 10 caracteres.');
        await this.api.save(
          'articulos/' + a.id + '/' + accion,
          accion === 'aprobar' ? {} : { motivo: this.motivo.trim() },
        );
        this.volver();
        await this.load();
      },
      accion === 'aprobar' ? 'Artículo publicado.' : 'Correcciones enviadas.',
    );
  }
  ionViewWillEnter() {
    this.vista = 'Biblioteca';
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
    this.motivo = '';
    this.borrador = undefined;
    this.archivo = undefined;
    if (this.imagen()) URL.revokeObjectURL(this.imagen());
    this.imagen.set('');
    this.detalle.set(null);
    this.error.set('');
    this.message.set('');
  }
  async load(n = 1) {
    if (this.vista === 'Revisión docente') {
      this.lista.set(await this.api.get<Articulo[]>('articulos/revision'));
      return;
    }
    if (this.vista === 'Mis artículos') {
      this.lista.set(await this.api.get<Articulo[]>('articulos/mios'));
      return;
    }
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

export function puedeRevisar(p: PerfilUsuario | null, a: Pick<Articulo, 'autor' | 'estado'>) {
  return p?.rol === 'docente' && p.id !== a.autor.id && a.estado === 'en_revision';
}
