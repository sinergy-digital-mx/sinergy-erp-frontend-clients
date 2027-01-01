/** Temas del inicio del Asistente IA. Cada uno se ve solo si el usuario tiene el permiso. */
export interface AssistantTopic {
  id: string;
  icon: string;
  tone: 'blue' | 'violet' | 'green' | 'amber' | 'rose' | 'teal';
  title: string;
  hint: string;
  permission: string;
  /** Preguntas de un toque; {periodo} se cambia por el periodo elegido. */
  asks?: TopicAsk[];
  /** Muestra los botones de periodo. */
  periods?: boolean;
  /** Arma la gráfica con botones. */
  chart?: boolean;
  form?: TopicForm;
}

export interface TopicAsk {
  label: string;
  prompt: string;
}

export interface TopicForm {
  file?: { label: string; accept: string; required: boolean };
  fields: TopicField[];
  submit: string;
  /** Arma el mensaje con lo que se llenó. */
  prompt: (values: Record<string, string>) => string;
}

export interface TopicField {
  key: string;
  label: string;
  placeholder: string;
  required: boolean;
  multiline?: boolean;
}

export const PERIODS = [
  { id: 'today', label: 'Hoy', text: 'de hoy' },
  { id: 'week', label: 'Esta semana', text: 'de esta semana' },
  { id: 'month', label: 'Este mes', text: 'de este mes' },
  { id: 'quarter', label: 'Últimos 3 meses', text: 'de los últimos 3 meses' },
  { id: 'year', label: 'Este año', text: 'de este año' },
] as const;
export type PeriodId = (typeof PERIODS)[number]['id'];

export const CHART_MEASURES = [
  { id: 'orders', label: 'Número de órdenes', text: 'el número de órdenes' },
  { id: 'total', label: 'Importe vendido', text: 'el importe vendido' },
] as const;
export type MeasureId = (typeof CHART_MEASURES)[number]['id'];

export const CHART_GROUPS = [
  { id: 'day', label: 'Día', text: 'por día' },
  { id: 'branch', label: 'Sucursal', text: 'por sucursal' },
  { id: 'seller', label: 'Vendedor', text: 'por vendedor' },
  { id: 'customer', label: 'Cliente', text: 'por cliente' },
  { id: 'product', label: 'Producto', text: 'por producto' },
  { id: 'status', label: 'Estatus', text: 'por estatus' },
] as const;
export type GroupId = (typeof CHART_GROUPS)[number]['id'];

const IMAGES = 'image/jpeg,image/png,image/webp';

export const ASSISTANT_TOPICS: AssistantTopic[] = [
  {
    id: 'orders',
    icon: 'fi-rr-shopping-cart',
    tone: 'blue',
    title: 'Órdenes',
    hint: 'Estatus, entregas y pagos',
    permission: 'sales_orders:Read',
    asks: [
      { label: '¿Cómo voy hoy?', prompt: 'Dame un resumen de las órdenes de hoy: cuántas, cuánto y en qué estatus están' },
      { label: 'Entregas de hoy', prompt: '¿Qué órdenes se entregan hoy?' },
      { label: 'Entregas de mañana', prompt: '¿Qué órdenes se entregan mañana?' },
      { label: 'Pendientes de pago', prompt: '¿Qué órdenes están pendientes de pago? No cuentes las canceladas' },
      { label: 'Esta semana contra la pasada', prompt: 'Compara las órdenes y ventas de esta semana con los mismos días de la semana pasada' },
    ],
    form: {
      fields: [{ key: 'search', label: 'Buscar una orden', placeholder: 'Folio o nombre del cliente', required: true }],
      submit: 'Buscar',
      prompt: (v) => `Busca la orden «${v['search']}» (puede ser folio o cliente) y dime en qué estatus está`,
    },
  },
  {
    id: 'charts',
    icon: 'fi-rr-chart-histogram',
    tone: 'violet',
    title: 'Gráficas',
    hint: 'Arma tu gráfica de ventas',
    permission: 'sales_orders:Read',
    periods: true,
    chart: true,
  },
  {
    id: 'customers',
    icon: 'fi-rr-users',
    tone: 'green',
    title: 'Clientes',
    hint: 'Cuántos compran y dónde',
    permission: 'customers:Read',
    periods: true,
    asks: [
      { label: '¿Cuántos me compraron?', prompt: '¿Cuántos clientes me compraron? Usa las métricas {periodo}' },
      { label: 'Clientes por sucursal', prompt: '¿Cuántos clientes compraron en cada sucursal? Usa las métricas {periodo}' },
      { label: 'Clientes que compran por primera vez', prompt: '¿Cuántos clientes compraron por primera vez? Usa las métricas {periodo}' },
      { label: 'Mis mejores clientes', prompt: 'Muéstrame la gráfica de mis mejores clientes por importe vendido {periodo}' },
      { label: 'Llevan 30 días sin comprar', prompt: '¿Qué clientes llevan más de 30 días sin comprar?' },
    ],
  },
  {
    id: 'products',
    icon: 'fi-rr-box-open',
    tone: 'amber',
    title: 'Productos',
    hint: 'Los más vendidos y búsqueda',
    permission: 'Product:Read',
    periods: true,
    asks: [
      { label: 'Más vendidos por importe', prompt: 'Muéstrame la gráfica de los productos más vendidos por importe {periodo}' },
      { label: 'Salen en más órdenes', prompt: 'Muéstrame la gráfica de los productos que salen en más órdenes {periodo}' },
    ],
    form: {
      fields: [{ key: 'search', label: 'Buscar un producto', placeholder: 'Nombre o SKU', required: true }],
      submit: 'Buscar',
      prompt: (v) => `Busca el producto «${v['search']}»`,
    },
  },
  {
    id: 'new-order',
    icon: 'fi-rr-add-document',
    tone: 'blue',
    title: 'Crear una orden',
    hint: 'Escribe el pedido y te la armo',
    permission: 'sales_orders:Create',
    form: {
      fields: [
        { key: 'customer', label: 'Cliente', placeholder: 'Nombre o razón social', required: true },
        { key: 'items', label: 'Qué quiere', placeholder: 'Ej. 10 triplay birch 3/4 y 2 cajas de tornillo', required: true, multiline: true },
      ],
      submit: 'Armar la orden',
      prompt: (v) => `Crea una orden de venta para ${v['customer']}: ${v['items']}`,
    },
  },
  {
    id: 'photo',
    icon: 'fi-rr-camera',
    tone: 'rose',
    title: 'Foto a un producto',
    hint: 'Sube la foto y dime cuál es',
    permission: 'Product:Update',
    form: {
      file: { label: 'Foto del producto', accept: IMAGES, required: true },
      fields: [{ key: 'product', label: 'Producto', placeholder: 'Nombre o SKU; puedes poner varios', required: true }],
      submit: 'Buscar el producto',
      prompt: (v) => `Sube esta foto al producto: ${v['product']}`,
    },
  },
  {
    id: 'whatsapp',
    icon: 'fi-rr-paper-plane',
    tone: 'green',
    title: 'Promoción por WhatsApp',
    hint: 'Manda una imagen o PDF',
    permission: 'whatsapp:Create',
    form: {
      file: { label: 'Imagen o PDF', accept: `${IMAGES},application/pdf`, required: true },
      fields: [
        { key: 'to', label: 'Para quién', placeholder: 'Cliente o número', required: true },
        { key: 'message', label: 'Mensaje (opcional)', placeholder: 'Si lo dejas vacío, te propongo uno', required: false, multiline: true },
      ],
      submit: 'Preparar el envío',
      prompt: (v) =>
        `Manda este archivo por WhatsApp a ${v['to']}. ${v['message'] ? `Con este mensaje: ${v['message']}` : 'Propón un mensaje corto'}`,
    },
  },
  {
    id: 'driver',
    icon: 'fi-rr-truck-side',
    tone: 'teal',
    title: 'Nuevo chofer',
    hint: 'Leo los datos de su licencia',
    permission: 'Shipping:Read',
    form: {
      file: { label: 'Foto de la licencia', accept: `${IMAGES},application/pdf`, required: true },
      fields: [
        { key: 'email', label: 'Correo', placeholder: 'Con él entra a su portal', required: false },
        { key: 'phone', label: 'Teléfono', placeholder: '10 dígitos', required: false },
      ],
      submit: 'Leer la licencia',
      prompt: (v) =>
        ['Crea un chofer con los datos de esta licencia.', v['email'] && `Correo: ${v['email']}.`, v['phone'] && `Teléfono: ${v['phone']}.`]
          .filter(Boolean)
          .join(' '),
    },
  },
];

export function askPrompt(ask: TopicAsk, period: PeriodId): string {
  return ask.prompt.replace('{periodo}', periodText(period));
}

export function chartPrompt(measure: MeasureId, group: GroupId, period: PeriodId): string {
  const what = CHART_MEASURES.find((item) => item.id === measure)!.text;
  // «Este año por día» no se lee: se pide por mes; tres meses, por semana.
  const by =
    group === 'day' && period === 'year' ? 'por mes'
    : group === 'day' && period === 'quarter' ? 'por semana'
    : CHART_GROUPS.find((item) => item.id === group)!.text;
  return `Hazme una gráfica con ${what} ${by}, ${periodText(period)}`;
}

/** Falta algo obligatorio del formulario. */
export function formReady(form: TopicForm, values: Record<string, string>, hasFile: boolean): boolean {
  if (form.file?.required && !hasFile) return false;
  return form.fields.every((field) => !field.required || !!values[field.key]?.trim());
}

function periodText(period: PeriodId): string {
  return PERIODS.find((item) => item.id === period)!.text;
}
