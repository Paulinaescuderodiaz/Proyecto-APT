import { Component, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PerfilUsuario } from '../services/auth.service';
import { Panel } from './api';
export const autor = (p: PerfilUsuario) => p.rol === 'estudiante' || p.rol === 'docente';
@Component({
  selector: 'app-roles',
  imports: [FormsModule],
  template: ` <section class="ph panel">
    <h2>Rol de la cuenta · {{ cuenta().rol || 'tutor' }}</h2>
    @if (cuenta().rol === 'docente') {
      <p>Busca por nombre o correo para administrar permisos.</p>
      <form class="row" ngNativeValidate (ngSubmit)="search()">
        <label>Buscar usuario<input name="q" minlength="3" required [(ngModel)]="q" /></label>
        <button [disabled]="busy()">Buscar usuario</button>
      </form>
      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }
      @if (message()) {
        <p role="status">{{ message() }}</p>
      }
      @for (u of users(); track u.id) {
        <article class="panel">
          <strong>{{ u.nombre }}</strong>
          <p>{{ u.email }} · {{ u.rol }}</p>
          @if (u.id !== cuenta().id) {
            <label
              >Nuevo rol<select #rol [value]="u.rol">
                <option value="tutor">Tutor</option>
                <option value="estudiante">Estudiante</option>
                <option value="docente">Docente</option>
              </select></label
            >
            <button [disabled]="busy()" (click)="change(u, rol.value)">Actualizar rol</button>
          }
        </article>
      } @empty {
        @if (users()) {
          <p>No se encontraron usuarios.</p>
        }
      }
    } @else {
      <p>Un docente puede actualizar tus permisos académicos.</p>
    }
  </section>`,
})
export class RolesComponent extends Panel {
  cuenta = input.required<PerfilUsuario>();
  users = signal<PerfilUsuario[] | null>(null);
  q = '';
  search() {
    this.run(async () => {
      if (this.q.trim().length < 3) throw Error('Ingresa al menos tres caracteres.');
      this.users.set(
        await this.api.get<PerfilUsuario[]>('usuarios?q=' + encodeURIComponent(this.q.trim())),
      );
    });
  }
  change(user: PerfilUsuario, rol: string) {
    if (rol === user.rol || !confirm('¿Asignar el rol ' + rol + ' a ' + user.email + '?')) return;
    this.run(async () => {
      const updated = await this.api.put<PerfilUsuario>('usuarios/' + user.id + '/rol', { rol });
      this.users.update((list) => list?.map((u) => (u.id === updated.id ? updated : u)) ?? null);
    }, 'Rol actualizado.');
  }
}
