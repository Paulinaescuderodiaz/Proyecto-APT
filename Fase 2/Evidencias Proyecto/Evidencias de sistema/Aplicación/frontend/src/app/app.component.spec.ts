import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AppComponent } from './app.component';

@Component({ template: '' })
class PaginaPrueba {}

// Prueba básica de creación del componente; no comprueba el flujo completo de la pantalla.
describe('AppComponent', () => {
  it('muestra la navegación de cuenta, marca mensajes activos y la retira al volver al login', async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([
        { path: 'conversaciones/:id', component: PaginaPrueba },
        { path: 'login', component: PaginaPrueba },
      ])],
    }).compileComponents();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/conversaciones/7?origen=busqueda');
    fixture.detectChanges();
    await fixture.whenStable();
    const menu = fixture.nativeElement.querySelector('nav');
    expect(menu).toBeTruthy();
    expect(menu.querySelector('[aria-current="page"]')?.textContent.trim()).toBe('Mensajes');
    await router.navigateByUrl('/login');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('nav')).toBeNull();
  });
  it('should create the app', async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([])]
    }).compileComponents();
    
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });
});
