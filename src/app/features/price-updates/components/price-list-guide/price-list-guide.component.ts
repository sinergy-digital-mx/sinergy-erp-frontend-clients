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
      title: 'Crea un borrador con sus listas',
      text: 'Botón "Nueva versión". Le pones nombre (sale solo: "Semana 49 · 2026"), la fecha y hora en que entra en vigor, y eliges las listas que vas a trabajar. Salen solo los productos con precio en esas listas: si una tiene 200 y otra 100, y comparten 70, verás 230.',
      tip: 'Puedes tener varios borradores, cada uno con sus listas.',
    },
    {
      n: 2,
      icon: 'fi-rr-settings',
      title: 'Agrega o quita listas con el engrane',
      text: 'En la hoja, el engrane "Listas" muestra u oculta cada lista, cambia su nombre y margen, la quita del borrador o agrega otra. Si una lista ya está en otro borrador, te dice en cuál para que la quites de ahí.',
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
      title: 'Publica ahora o prográmalo',
      text: 'Puedes publicar en ese momento o elegir fecha y hora: el sistema cambia los precios solo, a la hora que pusiste. Los precios cambiados pasan a las listas que usan órdenes de venta y cotizaciones. Las listas que no están en el borrador no se mueven.',
      tip: 'Mientras está programado no se edita; quítale la programación para cambiarlo. Publicar no se puede deshacer, pero puedes crear otra versión.',
    },
    {
      n: 6,
      icon: 'fi-rr-paper-plane',
      title: 'Descarga y envía a tus clientes',
      text: 'En "Envío de listas" están siempre todas tus listas, haya o no borrador: descarga en PDF o Excel, o mándalas por correo. Con el botón IA le dices cómo quieres el archivo, para toda la lista o para un cliente, y puedes adjuntar un ejemplo.',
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
    { tone: 'info', label: 'Programada', text: 'Se publica sola a su fecha y hora de Tijuana. Mientras tanto siguen los precios de hoy.' },
    { tone: 'good', label: 'Vigente', text: 'Sus precios son los que se usan hoy en sus listas.' },
    { tone: 'bad', label: 'Vigencia vencida', text: 'Sigue en uso, pero ya pasó su fecha. Es el aviso para crear la siguiente.' },
    { tone: 'neutral', label: 'Reemplazada', text: 'Historial con sus costos y precios. Se puede consultar y descargar.' },
  ];
}
