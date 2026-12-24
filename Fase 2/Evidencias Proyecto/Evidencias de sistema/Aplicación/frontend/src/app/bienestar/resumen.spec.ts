import { TestBed } from '@angular/core/testing';
import { expect, it, vi } from 'vitest';
import { Api } from './api';
import { ResumenComponent } from './resumen';
it('consulta la ficha seleccionada y muestra sus totales', async () => {
  const get = vi.fn().mockResolvedValue({
    resumen: { conteos: { consultas: 3, vacunas: 1, desparasitaciones: 0, procedimientos: 0 } },
  });
  TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: { get } }] });
  const f = TestBed.createComponent(ResumenComponent);
  f.componentRef.setInput('mascota', 8);
  f.detectChanges();
  await f.whenStable();
  f.detectChanges();
  expect(get).toHaveBeenCalledWith('fichas/mascota/8?pestana=resumen');
  expect(f.nativeElement.textContent).toContain('3 consultas');
});

it('ignora el resumen tardío al cambiar de mascota',async()=>{
 let terminar!: (v:unknown)=>void; const pendiente = new Promise(resolve=>{terminar=resolve;});
 const get=vi.fn().mockReturnValueOnce(pendiente).mockResolvedValueOnce({resumen:{conteos:{consultas:2}}});
 TestBed.configureTestingModule({providers:[{provide:Api,useValue:{get}}]});
 const f=TestBed.createComponent(ResumenComponent);
 f.componentRef.setInput('mascota',1); f.detectChanges();
 f.componentRef.setInput('mascota',2); f.detectChanges();
 terminar({resumen:{conteos:{consultas:1}}});
 await f.whenStable();f.detectChanges();
 expect(get).toHaveBeenCalledTimes(2);
 expect(f.componentInstance.data()?.conteos.consultas).toBe(2);
});
