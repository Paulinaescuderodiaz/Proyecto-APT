import { Component } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { RouterLink } from '@angular/router';
@Component({
  selector: 'app-cabecera',
  imports: [IonIcon, RouterLink],
  templateUrl: './cabecera.html',
  styleUrl: './cabecera.scss',
})
export class CabeceraComponent {}
