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
      text: 'Botón "Nueva versión". Le pones nombre (sale solo: "Semana 49 · 2026"), la vigencia y eliges qué listas vas a modificar. El borrador copia los precios que hoy están en uso y el último costo de compra de cada producto.',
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
      title: 'Revisa y trae los costos',
      text: 'Si un costo cambia en "Costos de compra" mientras tienes un borrador, la hoja te avisa y muestra el costo nuevo. Tú decides: "Usar" lo trae para ese producto y "Traer todos" para todos. Al traerlo, sus precios se recalculan con el margen.',
      tip: '"Traer todos" respeta los costos que ajustaste a mano (con candado).',
    },
    {
      n: 4,
      icon: 'fi-rr-calculator',
      title: 'Ajusta los precios',
      text: 'Da clic en el costo base o en un precio: se abre la ventana del producto con todas las listas visibles. El costo ya viene de Compras (por caja, docena o kilo); si lo cambias aquí es solo para este borrador. Los precios se calculan con el margen del producto en cada lista; después ajusta el precio o el margen de cada una y guarda todo junto.',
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
    { code: 'Compras', text: 'Costo de compra que tiene esta versión, como lo dio Compras: por caja, docena o kilo. Si hay uno más nuevo, sale abajo en el borrador. Si no hay, el de la última orden de compra recibida.' },
    { code: 'Costo base', text: 'El valor sobre el que se aplica el margen. Es el de Compras; con candado, se ajustó en este borrador. En el kilo ya viene dividido: Compras dice 280 por caja y aquí sale 29.79 (÷ 9.4).' },
    { code: 'L1, L2…', text: 'Una columna por lista, con la unidad base y la siguiente. Abajo, tachado, el precio vigente si cambió.' },
  ];

  readonly statuses = [
    { tone: 'warn', label: 'Borrador', text: 'Se está preparando. Nada cambia en ventas.' },
    { tone: 'good', label: 'Vigente', text: 'Sus precios son los que se usan hoy. Solo hay una.' },
    { tone: 'bad', label: 'Vigencia vencida', text: 'Sigue en uso, pero ya pasó su fecha. Es el aviso para crear la siguiente.' },
    { tone: 'neutral', label: 'Reemplazada', text: 'Historial con sus costos y precios. Se puede consultar y descargar.' },
  ];
}
