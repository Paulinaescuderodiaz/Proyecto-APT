import { inject, Injectable, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../services/auth.service';

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private root = 'http://localhost:3000/api/';
  private get headers() {
    return { Authorization: 'Bearer ' + this.auth.obtenerToken() };
  }
  get<T>(path: string) {
    return firstValueFrom(this.http.get<T>(this.root + path, { headers: this.headers }));
  }
  image(path: string) {
    return firstValueFrom(
      this.http.get(this.root + path, { headers: this.headers, responseType: 'blob' }),
    );
  }
  put<T>(path: string, body: unknown) {
    return firstValueFrom(this.http.put<T>(this.root + path, body, { headers: this.headers }));
  }
  save<T = unknown>(path: string, body: unknown, id?: number) {
    return firstValueFrom(
      this.http.request<T>(id ? 'PUT' : 'POST', this.root + path + (id ? '/' + id : ''), {
        body,
        headers: this.headers,
      }),
    );
  }
}
export class Panel {
  api = inject(Api);
  busy = signal(false);
  error = signal('');
  message = signal('');
  async run(task: () => Promise<void>, success = '') {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await task();
      this.message.set(success);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.busy.set(false);
    }
  }
}

export function mensajeError(e: unknown): string {
  if (!(e instanceof HttpErrorResponse)) return e instanceof Error ? e.message : 'No se pudo completar la operación.';
  if (e.status === 401) return 'La sesión venció. Vuelve a iniciar sesión.';
  if (e.status === 403) return 'Tu cuenta no tiene permiso para esta acción. Actualiza la página.';
  if (e.status === 0) return 'No hay conexión con el servidor. Intenta de nuevo.';
  if (e.status >= 500) return 'El servidor no pudo completar la operación. Intenta de nuevo.';
  return typeof e.error?.error === 'string' ? e.error.error : 'No se pudo completar la operación.';
}
