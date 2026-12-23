import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { ViewColorsService } from './view-colors.service';

describe('ViewColorsService', () => {
  const setup = (settings: unknown) => {
    TestBed.configureTestingModule({ providers: [{ provide: HttpClient, useValue: { get: () => of({ settings }) } }] });
    const service = TestBed.inject(ViewColorsService);
    service.load('sales-order-list').subscribe();
    return service;
  };

  it('gana la fila, luego el valor y al final la columna', () => {
    const service = setup({
      columns: { status: 'blue', total: 'green' },
      values: { 'status:Creada': { color: 'red' }, 'payment:Pendiente': { color: 'pink', row: true } },
    });
    const cell = (column: string, values: Record<string, string>) => service.cell('sales-order-list', column, values);
    expect(cell('status', { status: 'Creada', payment: 'Pagado' })).toBe('#fee2e2');
    expect(cell('status', { status: 'Surtida', payment: 'Pagado' })).toBe('#dbeafe');
    expect(cell('status', { status: 'Creada', payment: 'Pendiente' })).toBe('#fce7f3');
  });

  it('sin configuración o con un color desconocido no pinta', () => {
    expect(setup(null).cell('sales-order-list', 'total', { status: 'Creada' })).toBeNull();
  });
});
