import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  homeOutline,
  bookOutline,
  calendarOutline,
  businessOutline,
  pawOutline,
  waterOutline,
  peopleOutline,
  chatbubbleOutline,
  notificationsOutline,
  personOutline,
  logOutOutline,
} from 'ionicons/icons';

import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-web-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IonIcon],
  templateUrl: './web-sidebar.component.html',
  styleUrls: ['./web-sidebar.component.scss'],
})
export class WebSidebarComponent {
  private authService = inject(AuthService);
  readonly router = inject(Router);

  readonly menu = [
    { nombre: 'Inicio', ruta: '/home', icono: 'home-outline' },
    { nombre: 'Mis mascotas', ruta: '/mascotas', icono: 'paw-outline' },
    { nombre: 'Educación', ruta: '/educacion', icono: 'book-outline' },
    { nombre: 'Agenda', ruta: '/agenda', icono: 'calendar-outline' },
    { nombre: 'Clínicas', ruta: '/clinicas', icono: 'business-outline' },
    { nombre: 'Solicitudes de sangre', ruta: '/solicitudes-sangre', icono: 'water-outline' },
    { nombre: 'Buscar donantes', ruta: '/buscar-donantes', icono: 'people-outline' },
    { nombre: 'Conversaciones', ruta: '/conversaciones', icono: 'chatbubble-outline' },
    { nombre: 'Notificaciones', ruta: '/notificaciones', icono: 'notifications-outline' },
    { nombre: 'Mi perfil', ruta: '/perfil', icono: 'person-outline' },
  ];

  constructor() {
    addIcons({
      homeOutline,
      bookOutline,
      calendarOutline,
      businessOutline,
      pawOutline,
      waterOutline,
      peopleOutline,
      chatbubbleOutline,
      notificationsOutline,
      personOutline,
      logOutOutline,
    });
  }

  get actual() {
    const url = this.router.lastSuccessfulNavigation()?.finalUrl?.toString() || this.router.url;
    return '/' + url.split(/[?#]/)[0].split('/')[1];
  }

  cerrarSesion(): void {
    this.authService.logout();
    void this.router.navigate(['/login'], {
      replaceUrl: true,
    });
  }
}
