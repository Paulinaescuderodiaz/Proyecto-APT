import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';

// Registro persistido que devuelve el backend.
export interface RegistroMedico {
  id: number;
  mascotaId: number;
  veterinario?: string | null;
  motivo?: string | null;
  recomendaciones?: string | null;
  diagnostico: string;
  fecha: string;
  tratamiento: string | null;
}

// Datos enviados al guardar un diagnóstico.
export interface RegistroMedicoData {
  mascotaId: number;
  veterinario?: string | null;
  motivo?: string | null;
  recomendaciones?: string | null;
  diagnostico: string;
  fecha: string;
  tratamiento: string;
}

@Injectable({ providedIn: 'root' })
export class RegistroMedicoService {
  private http = inject(HttpClient);
  private authService = inject(AuthService);

  private apiUrl = 'http://localhost:3000/api/registros-medicos';

  // El backend verifica el token y que la mascota pertenezca al usuario.
  private headers(): HttpHeaders {
    return new HttpHeaders({
      Authorization: `Bearer ${this.authService.obtenerToken()}`,
    });
  }

  listar(mascotaId: number): Observable<RegistroMedico[]> {
    return this.http.get<RegistroMedico[]>(
      `${this.apiUrl}/mascota/${mascotaId}`,
      { headers: this.headers() }
    );
  }

  obtener(id: number): Observable<RegistroMedico> {
    return this.http.get<RegistroMedico>(`${this.apiUrl}/${id}`, { headers: this.headers() });
  }

  crear(datos: RegistroMedicoData): Observable<RegistroMedico> {
    return this.http.post<RegistroMedico>(
      this.apiUrl,
      datos,
      { headers: this.headers() }
    );
  }
}