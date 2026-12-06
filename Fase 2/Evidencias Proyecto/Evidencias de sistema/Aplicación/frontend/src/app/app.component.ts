import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';
import { IonApp, IonRouterOutlet } from '@ionic/angular';

// Componente raíz: aloja el contenedor Ionic y la página correspondiente a la ruta actual.
@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet, RouterLink, RouterLinkActive],
  styleUrls: ['app.component.scss'],
})
export class AppComponent {
  private readonly router = inject(Router);
  private readonly ruta = toSignal(this.router.events.pipe(
    filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    map(event => event.urlAfterRedirects),
    startWith(this.router.url),
  ));
  readonly enlaces = [
    { ruta: '/home', nombre: 'Inicio' },
    { ruta: '/mascotas', nombre: 'Mis mascotas' },
    { ruta: '/buscar-donantes', nombre: 'Buscar donantes' },
    { ruta: '/solicitudes-sangre', nombre: 'Solicitudes de sangre' },
    { ruta: '/notificaciones', nombre: 'Notificaciones' },
    { ruta: '/conversaciones', nombre: 'Mensajes' },
    { ruta: '/perfil', nombre: 'Mi perfil' },
  ];
  get mostrarNavegacion(): boolean {
    const path = (this.ruta() ?? '').split(/[?#]/)[0];
    return this.enlaces.some(enlace => path === enlace.ruta || path.startsWith(enlace.ruta + '/'));
  }
}
