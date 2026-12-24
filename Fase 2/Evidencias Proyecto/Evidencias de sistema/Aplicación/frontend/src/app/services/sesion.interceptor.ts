import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { AuthService } from './auth.service';

// Las peticiones de inicio de sesión y registro gestionan sus propios errores.
export const sesionInterceptor: HttpInterceptorFn = (req, next) => {
  const bearer = req.headers.get('Authorization');
  if (!bearer || !req.url.startsWith('http://localhost:3000/api/')) return next(req);
  const auth = inject(AuthService);
  const vigente = () => bearer === 'Bearer ' + auth.obtenerToken();
  return next(req).pipe(tap({
    next: event => {
      if (event instanceof HttpResponse && !vigente()) {
        throw new Error('La sesión cambió. Vuelve a abrir esta página.');
      }
    },
    error: (e: HttpErrorResponse) => {
      if (e.status === 401 && vigente()) auth.logout();
    }
  }));
};
