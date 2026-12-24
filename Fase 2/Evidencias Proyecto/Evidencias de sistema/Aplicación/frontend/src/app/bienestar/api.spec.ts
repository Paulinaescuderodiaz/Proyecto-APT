import {HttpErrorResponse} from '@angular/common/http';
import {it,expect} from 'vitest';
import {mensajeError} from './api';
it.each([[401,'sesión'],[403,'permiso'],[500,'servidor'],[0,'conexión']] as const)('distingue el estado %s sin exponer detalles técnicos',(status,texto)=>{
  const error=new HttpErrorResponse({status,error:{error:'detalle privado'}});
  expect(mensajeError(error)).toContain(texto);
  expect(mensajeError(error)).not.toContain('privado');
});
