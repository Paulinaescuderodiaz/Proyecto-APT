import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { NgForm } from '@angular/forms';
import { vi } from 'vitest';
import { By } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { DonanteComponent } from '../../components/donante.component';
import { beforeEach, describe, expect, it } from 'vitest';
import { MascotasPage } from './mascotas.page';
import { MascotaService } from '../../services/mascota.service';

// Comprueba que la pantalla de mascotas se puede crear.
describe('MascotasPage', () => {
  let component: MascotasPage;
  let fixture: ComponentFixture<MascotasPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MascotasPage],
      providers: [
        // Proporciona ActivatedRoute y las dependencias de RouterLink.
        provideRouter([]),
        provideHttpClient(),

        // Al entrar se consultan las mascotas; respondemos con una lista vacía.
        {
          provide: MascotaService,
          useValue: {
            listar: () => of([]),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MascotasPage);
    component = fixture.componentInstance;
    component.ionViewWillEnter();
    fixture.detectChanges();
  });

  it('mantiene el donante y el aviso de la API al cargar y reabrir una mascota', async () => {
    const donante = { id: 3, mascotaId: 7, grupoSanguineo: 'A', estado: 'activo' as const, createdAt: '2026-11-02' };
    const aviso = 'Validación veterinaria presencial obligatoria';
    const servicio = TestBed.inject(MascotaService);
    servicio.listar = () => of([{
      id: 7, nombre: 'Kali', especie: 'Gato', raza: null, foto: null,
      usuarioId: 1, createdAt: '2026-11-02', donante, aviso,
    }]);
    component.cargarMascotas();
    fixture.nativeElement.querySelector('.tarjeta').click();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    let panel = fixture.debugElement.query(By.directive(DonanteComponent)).componentInstance;
    expect(panel.registro).toEqual(donante);
    expect(panel.avisoVeterinario).toBe(aviso);
    fixture.nativeElement.querySelector('.volver').click();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.tarjeta').click();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    panel = fixture.debugElement.query(By.directive(DonanteComponent)).componentInstance;
    expect(panel.registro).toEqual(donante);
    expect(fixture.nativeElement.textContent).toContain(aviso);
  });

  it('crea la pantalla de mascotas', () => {
    expect(component).toBeTruthy();
  });
  it('rechaza una fecha futura sin enviar una petición', () => {
    const servicio = TestBed.inject(MascotaService); servicio.crear = vi.fn();
    component.abrirFormulario(); component.nombre = 'Luna'; component.especie = 'Gato'; component.fechaNacimiento = '2999-01-01';
    component.agregar({invalid:false} as NgForm);
    expect(servicio.crear).not.toHaveBeenCalled(); expect(component.errorGuardado).toContain('futura');
  });
  it('envía nacimiento y sexo en el alta y utiliza la respuesta confirmada', () => {
    const servicio = TestBed.inject(MascotaService);
    servicio.crear = vi.fn().mockReturnValue(of({id:8,nombre:'Luna',especie:'Gato',raza:null,foto:null,usuarioId:1,createdAt:'2026-11-12',fechaNacimiento:'2023-03-10T00:00:00Z',sexo:'hembra'}));
    component.abrirFormulario(); component.nombre = 'Luna'; component.especie = 'Gato';
    component.fechaNacimiento = '2023-03-10'; component.sexo = 'hembra'; component.agregar({invalid:false} as NgForm);
    expect(servicio.crear).toHaveBeenCalledWith({nombre:'Luna',especie:'Gato',raza:'',foto:'',fechaNacimiento:'2023-03-10',sexo:'hembra'});
    expect(component.mascotas[0].fechaNacimiento).toBe('2023-03-10'); expect(component.mascotas[0].sexo).toBe('hembra');
  });


  it('normaliza el microchip sin perder ceros y permite quitarlo junto con su fecha', () => {
    const servicio = TestBed.inject(MascotaService);
    const mascota = { id: 9, nombre: 'Sol', especie: 'Gato', raza: '', foto: '' };
    const chip = { microchip: '001234567890123', fechaMicrochip: '2024-03-01' };
    servicio.crear = vi.fn().mockReturnValue(of({ ...mascota, ...chip }));
    servicio.actualizar = vi.fn().mockReturnValue(of(mascota));
    component.abrirFormulario();
    component.nombre = mascota.nombre;
    component.especie = mascota.especie;
    component.microchip = '001 234-567 890 123';
    component.fechaMicrochip = chip.fechaMicrochip;
    component.agregar({ invalid: false } as NgForm);
    expect(servicio.crear).toHaveBeenCalledWith(expect.objectContaining(chip));
    component.editarMascota(component.mascotas[0]);
    expect(component.microchip).toBe(chip.microchip);
    expect(component.fechaMicrochip).toBe(chip.fechaMicrochip);
    component.microchip = '';
    component.fechaMicrochip = '';
    component.agregar({ invalid: false } as NgForm);
    expect(servicio.actualizar).toHaveBeenCalledWith(9, expect.objectContaining({
      microchip: null, fechaMicrochip: null,
    }));
    expect(component.mascotas[0].microchip).toBeFalsy();
  });

  it.each([
    ['123', '', '15 dígitos'],
    ['', '2024-01-01', 'Indica el número'],
    ['001234567890123', '2999-01-01', 'futura'],
  ])('rechaza el microchip %s con fecha %s', (numero, fecha, mensaje) => {
    const servicio = TestBed.inject(MascotaService);
    servicio.crear = vi.fn();
    component.abrirFormulario();
    component.nombre = 'Sol';
    component.especie = 'Gato';
    component.microchip = numero;
    component.fechaMicrochip = fecha;
    component.agregar({ invalid: false } as NgForm);
    expect(servicio.crear).not.toHaveBeenCalled();
    expect(component.errorGuardado).toContain(mensaje);
  });

  it('conserva el formulario si el microchip ya está registrado', () => {
    const servicio = TestBed.inject(MascotaService);
    servicio.crear = vi.fn().mockReturnValue(throwError(() => ({ status: 409 })));
    component.abrirFormulario();
    component.nombre = 'Sol';
    component.especie = 'Gato';
    component.microchip = '001234567890123';
    component.agregar({ invalid: false } as NgForm);
    expect(component.errorGuardado).toContain('ya está registrado');
    expect(component.microchip).toBe('001234567890123');
    expect(component.guardando).toBe(false);
    expect(component.mostrarFormulario).toBe(true);
  });
  it('consulta una vez y distingue un fallo de red de una lista vacía', () => {
    const servicio = TestBed.inject(MascotaService);
    servicio.listar = vi.fn().mockReturnValue(throwError(() => new Error('Sin conexión')));
    component.ionViewWillEnter();
    fixture.detectChanges();
    expect(servicio.listar).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('No se pudo cargar');
    expect(fixture.nativeElement.querySelector('app-listado')).toBeNull();
    servicio.listar = () => of([]);
    component.cargarMascotas();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-listado')).toBeTruthy();
  });
});