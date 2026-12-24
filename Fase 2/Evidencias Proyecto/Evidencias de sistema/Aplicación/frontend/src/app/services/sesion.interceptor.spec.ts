import { TestBed } from '@angular/core/testing';
import { provideHttpClient, HttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { afterEach, it, expect } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { sesionInterceptor } from './sesion.interceptor';

const url='http://localhost:3000/api/auth/perfil';
function consulta(){
  TestBed.configureTestingModule({providers:[provideHttpClient(withInterceptors([sesionInterceptor])),provideHttpClientTesting()]});
  localStorage.setItem('pethub_token','anterior');
  const respuesta=firstValueFrom(TestBed.inject(HttpClient).get(url,{headers:{Authorization:'Bearer anterior'}}));
  return {respuesta,peticion:TestBed.inject(HttpTestingController).expectOne(url)};
}
afterEach(()=>{localStorage.clear();TestBed.resetTestingModule()});
it('descarta la respuesta tardía de otra sesión',async()=>{
 const {respuesta,peticion}=consulta();
 localStorage.setItem('pethub_token','nueva');
 peticion.flush({nombre:'Cuenta anterior'});
 await expect(respuesta).rejects.toThrow(/sesión cambió/);
});
it.each([[401,'anterior',null],[403,'anterior','anterior'],[401,'nueva','nueva']] as const)('protege la sesión al recibir %s con cuenta %s',async(status,actual,esperada)=>{
 const {respuesta,peticion}=consulta();
 localStorage.setItem('pethub_token',actual);
 peticion.flush({}, {status,statusText:'Acceso denegado'});
 await expect(respuesta).rejects.toMatchObject({status});
 expect(localStorage.getItem('pethub_token')).toBe(esperada);
});
