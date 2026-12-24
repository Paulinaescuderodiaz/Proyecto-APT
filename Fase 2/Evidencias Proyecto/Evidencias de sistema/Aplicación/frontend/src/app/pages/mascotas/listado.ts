import { Component, input, output } from '@angular/core';
import type { Mascota } from './mascotas.page';
@Component({
  selector: 'app-listado',
  imports: [],
  templateUrl: './listado.html',
  styleUrl: './listado.scss',
})
export class ListadoComponent {
  mascotas = input.required<Mascota[]>();
  abrir = output<Mascota>();
  agregar = output<void>();
}
