
import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { WebSidebarComponent } from './components/web-sidebar/web-sidebar.component';

@Component({
  selector: 'app-root',
  host: {
    '(window:storage)': 'onStorage($event)',
    '(window:pethub-logout)': 'onLogout()',
  },
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
  imports: [
    IonApp,
    IonRouterOutlet,
    WebSidebarComponent
  ],
})
export class AppComponent {

  private router = inject(Router);

  // Ionic conserva las páginas en memoria. Un cambio de cuenta requiere desechar la pila.
  onStorage(event: StorageEvent) {
    if (event.storageArea === localStorage && (event.key === 'pethub_token' || event.key === null)) {
      window.location.reload();
    }
  }

  onLogout() {
    window.location.replace('/login');
  }

  get mostrarSidebar(): boolean {
    const ruta = (this.router.lastSuccessfulNavigation()?.finalUrl?.toString() || this.router.url).split(/[?#]/)[0];

    const rutasPrivadas = [
      '/educacion',
      '/agenda',
      '/clinicas',
      '/home',
      '/mascotas',
      '/perfil',
      '/solicitudes-sangre',
      '/buscar-donantes',
      '/conversaciones',
      '/notificaciones'
    ];

    return rutasPrivadas.some(
      privada =>
        ruta === privada ||
        ruta.startsWith(privada + '/')
    );
  }
}
