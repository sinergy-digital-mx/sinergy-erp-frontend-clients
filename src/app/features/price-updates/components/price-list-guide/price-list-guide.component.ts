import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Pestaña "Cómo funciona": instrucciones del módulo de versiones de listas de precio. */
@Component({
  selector: 'app-price-list-guide',
  standalone: true,
  templateUrl: './price-list-guide.component.html',
  styleUrl: './price-list-guide.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriceListGuideComponent {
  readonly steps = [
    {
      n: 1,
      icon: 'fi-rr-add-document',
      title: 'Crea la versión de la semana',
      text: 'Botón "Nueva versión". Le pones nombre (sale solo: "Semana 49 · 2026"), la vigencia y eliges qué listas vas a modificar. El borrador copia los precios que hoy están en uso y toma la foto de costos.',
      tip: 'Solo hay un borrador a la vez.',
    },
    {
      n: 2,
      icon: 'fi-rr-settings',
      title: 'Elige con el engrane qué listas ver y modificar',
      text: 'En la hoja, el engrane "Listas" tiene dos columnas: el ojo muestra u oculta la lista en la hoja, y el lápiz la deja modificar en este borrador. Las listas sin lápiz se ven con candado y pasan igual a la versión.',
      tip: 'Ver solo 2 o 3 listas hace la hoja más cómoda. Las ocultas no se pierden.',
    },
    {
      n: 3,
      icon: 'fi-rr-chart-line-up',
      title: 'Revisa los costos',
      text: 'Por producto ves el costo base vigente, la última compra y el costo base del borrador. La última compra sale en rojo si va al alza y en verde si va a la baja contra la compra anterior. Usa los filtros "Al alza" y "A la baja" para revisar solo lo que se movió.',
      tip: '"Actualizar costos" vuelve a leer las compras recibidas y agrega productos nuevos.',
    },
    {
      n: 4,
      icon: 'fi-rr-calculator',
      title: 'Ajusta los precios',
      text: 'Da clic en el costo base o en un precio: se abre la ventana del producto con todas las listas visibles. Escribe el costo como te lo da compras (por caja, docena o kilo) y los precios se calculan con el margen del producto en cada lista; después ajusta el precio o el margen de cada una y guarda todo junto.',
      tip: 'Un precio distinto al del margen queda marcado con un punto. "Aplicar márgenes" recalcula todo el borrador.',
    },
    {
      n: 5,
      icon: 'fi-rr-rocket-lunch',
      title: 'Publica',
      text: 'Al publicar confirmas la vigencia. Los precios cambiados pasan a las listas que usan órdenes de venta y cotizaciones, y la versión anterior queda como "Reemplazada" (historial de solo lectura).',
      tip: 'Publicar no se puede deshacer, pero puedes crear otra versión cuando quieras.',
    },
    {
      n: 6,
      icon: 'fi-rr-paper-plane',
      title: 'Descarga y envía a tus clientes',
      text: 'En la pestaña "Envíos" cada lista tiene su tarjeta: descarga en PDF o Excel, o mándala por correo. Te propone los clientes que tienen esa lista asignada y puedes agregar otros o escribir un correo.',
      tip: 'Cada cliente recibe su propio correo. La bitácora guarda quién envió qué y cuándo.',
    },
  ];

  readonly columns = [
    { code: 'Base ant.', text: 'Costo base de la última versión publicada.' },
    { code: 'Últ. compra', text: 'Costo de la última orden de compra Recibida, en la unidad base, y su cambio contra la compra anterior.' },
    { code: 'Costo base', text: 'El valor sobre el que se aplica el margen, por caja, docena o kilo. Lo escribes tú (ícono de candado); si no, sale el vigente o la última compra.' },
    { code: 'L1, L2…', text: 'Una columna por lista, con la unidad base y la siguiente. Abajo, tachado, el precio vigente si cambió.' },
  ];

  readonly statuses = [
    { tone: 'warn', label: 'Borrador', text: 'Se está preparando. Nada cambia en ventas.' },
    { tone: 'good', label: 'Vigente', text: 'Sus precios son los que se usan hoy. Solo hay una.' },
    { tone: 'bad', label: 'Vigencia vencida', text: 'Sigue en uso, pero ya pasó su fecha. Es el aviso para crear la siguiente.' },
    { tone: 'neutral', label: 'Reemplazada', text: 'Historial. Se puede consultar y descargar.' },
  ];
}
