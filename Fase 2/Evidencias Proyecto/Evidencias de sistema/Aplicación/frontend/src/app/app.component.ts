
import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { WebSidebarComponent } from './components/web-sidebar/web-sidebar.component';

@Component({
  selector: 'app-root',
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
