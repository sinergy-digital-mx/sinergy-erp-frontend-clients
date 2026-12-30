import type { StatStripItem } from '../../../core/components/list-page';

/**
 * Qué significa cada término de Contabilidad, en lenguaje sencillo.
 * Se busca por nombre: si la empresa renombra una cuenta o crea una propia, no se explica.
 */
const TERMS: Record<string, string> = {
  // Balance general
  Activo: 'Todo lo que tiene la empresa y lo que le deben: dinero, mercancía, vehículos y cuentas por cobrar.',
  Pasivo: 'Todo lo que debe la empresa: a proveedores, al SAT, a empleados y al banco.',
  Capital: 'Lo que queda para los dueños si se resta lo que se debe a lo que se tiene.',
  'Activo circulante': 'Dinero y lo que se puede volver dinero en menos de un año, como mercancía y cobros pendientes.',
  'Activo no circulante': 'Bienes que se usan por varios años y no se compran para vender, como camiones y equipo.',
  'Pasivo a corto plazo': 'Deudas que se pagan en menos de un año.',
  'Pasivo a largo plazo': 'Deudas que se terminan de pagar en más de un año.',
  'Capital contable': 'La parte de los dueños: lo que aportaron más las ganancias que no han retirado.',
  'Total activo': 'La suma de todo lo que tiene la empresa. Debe ser igual al total de pasivo y capital.',
  'Total pasivo y capital': 'De dónde salió lo que tiene la empresa: deudas más la parte de los dueños.',
  'Utilidad del ejercicio': 'Lo que la empresa lleva ganado este año: ventas menos costos y gastos.',

  'Pérdida del ejercicio': 'Lo que la empresa lleva perdido este año: los costos y gastos fueron más que las ventas.',
  'Resultado de ejercicios anteriores por traspasar': 'Ganancia o pérdida de años pasados que aún no se pasa a su cuenta con una póliza.',

  // Lo que se tiene
  Caja: 'El dinero en efectivo que tiene la empresa.',
  'Caja y efectivo': 'Billetes y monedas en las cajas, antes de depositarlos al banco.',
  Bancos: 'El dinero en las cuentas de banco, según lo registrado aquí. Compáralo con el estado de cuenta.',
  'Bancos nacionales': 'Dinero en cuentas de bancos en México.',
  Clientes: 'Lo que los clientes todavía deben por ventas a crédito.',
  'Clientes nacionales': 'Lo que deben los clientes de México. Dentro aparece cada cliente.',
  'Deudores diversos': 'Dinero que deben personas que no son clientes, como un empleado con un vale.',
  'Vales y gastos por comprobar': 'Dinero entregado para un gasto y del que aún falta el comprobante.',
  'Impuestos a favor': 'Impuestos que se pagaron de más y se pueden recuperar o descontar después.',
  'IVA a favor': 'Se pagó más IVA a proveedores del que se cobró a clientes. Se puede descontar en los siguientes meses.',
  'Pagos provisionales': 'Adelantos de impuestos que se hacen durante el año.',
  'Pagos provisionales de impuesto sobre la renta': 'Adelantos mensuales del impuesto sobre la ganancia. Se restan del impuesto del año.',
  Inventario: 'Lo que costó la mercancía que todavía no se vende.',
  'Inventario de mercancías': 'Mercancía en almacén, a lo que costó y no a precio de venta.',
  'Impuestos acreditables pagados': 'Impuestos que ya se pagaron en compras y gastos, y que se pueden restar de los que se cobraron.',
  'IVA acreditable pagado': 'El IVA que ya se pagó a proveedores. Se resta del IVA cobrado a clientes.',
  'Impuesto especial acreditable pagado': 'Impuesto especial (el de bebidas, combustibles y otros productos) que ya se pagó a proveedores y se puede restar.',
  'Impuestos acreditables por pagar': 'Impuestos de compras a crédito. Se podrán restar cuando se le pague al proveedor.',
  'IVA pendiente de pago': 'El IVA de facturas de proveedores que aún no se pagan. Todavía no se puede restar.',
  'Impuesto especial pendiente de pago': 'Impuesto especial de facturas de proveedores que aún no se pagan.',
  'Anticipo a proveedores': 'Dinero que se adelantó a proveedores por algo que aún no entregan.',
  'Maquinaria y equipo': 'Lo que costaron las máquinas y el equipo de trabajo.',
  'Equipo de transporte': 'Lo que costaron los vehículos de la empresa.',
  'Vehículos de reparto': 'Lo que costaron los vehículos que se usan para entregar.',
  'Mobiliario y equipo de oficina': 'Lo que costaron escritorios, sillas, archiveros y equipo de oficina.',
  'Equipo de cómputo': 'Lo que costaron computadoras, impresoras y equipo parecido.',
  'Depreciación acumulada': 'El valor que los bienes han perdido por uso desde que se compraron. Se resta, por eso sale en rojo.',
  'Depreciación acumulada de activo fijo': 'El desgaste sumado de vehículos, máquinas y equipo desde su compra.',

  // Lo que se debe
  Proveedores: 'Lo que la empresa todavía debe por compras a crédito.',
  'Proveedores nacionales': 'Lo que se debe a proveedores de México. Dentro aparece cada proveedor.',
  'Acreedores diversos': 'Deudas con quienes no venden la mercancía, como un agente aduanal.',
  'Acreedores por gastos de importación': 'Lo que se debe por traer mercancía de otro país: aduana, fletes y trámites.',
  'Anticipos de clientes': 'Dinero que los clientes ya pagaron por algo que no se les ha entregado o facturado. Es una deuda con ellos.',
  'Impuestos trasladados cobrados': 'Impuestos que los clientes ya pagaron en sus compras. No son de la empresa: se entregan al SAT.',
  'IVA trasladado cobrado': 'El IVA que ya pagaron los clientes. Se le resta el IVA pagado a proveedores y la diferencia va al SAT.',
  'Impuesto especial trasladado cobrado': 'Impuesto especial que ya pagaron los clientes y que se entrega al SAT.',
  'Impuestos trasladados no cobrados': 'Impuestos de ventas a crédito que el cliente aún no paga.',
  'IVA trasladado no cobrado': 'El IVA de ventas a crédito. Se debe al SAT hasta que el cliente paga.',
  'Impuesto especial trasladado no cobrado': 'Impuesto especial de ventas que el cliente aún no paga.',
  'Sueldos por pagar': 'Sueldos que ya se ganaron los empleados y aún no se les pagan.',
  'Sueldos y salarios por pagar': 'Sueldos que ya se ganaron los empleados y aún no se les pagan.',
  'Seguridad social por pagar': 'Cuotas de seguro social y vivienda de los empleados que aún no se pagan.',
  'IMSS e Infonavit por pagar': 'Cuotas del seguro social y de vivienda de los empleados que aún no se pagan.',
  'Impuestos por pagar': 'Impuestos ya calculados que falta pagarle al SAT.',
  'IVA por pagar': 'La diferencia que se le debe al SAT: IVA cobrado a clientes menos IVA pagado a proveedores.',
  'Impuesto sobre la renta por pagar': 'Impuesto sobre la ganancia que ya se calculó y falta pagarle al SAT.',
  'Impuestos retenidos': 'Impuestos que se descontaron a otras personas al pagarles. Se entregan al SAT a nombre de ellas.',
  'Impuesto sobre la renta retenido por sueldos': 'El impuesto que se les descuenta a los empleados de su sueldo y se entrega al SAT.',
  'Impuesto sobre la renta retenido por honorarios': 'El impuesto que se descuenta al pagar a un profesionista, como un abogado o contador.',
  'Impuesto sobre la renta retenido por arrendamiento': 'El impuesto que se descuenta al pagar la renta de un local a una persona.',
  'IVA retenido': 'La parte del IVA que no se le paga al proveedor, sino directo al SAT. Pasa, por ejemplo, con fletes y honorarios.',
  'Cuentas por pagar a largo plazo': 'Deudas que se terminan de pagar en más de un año.',
  'Créditos bancarios a largo plazo': 'Préstamos del banco que se terminan de pagar en más de un año.',

  // De los dueños
  'Capital social': 'El dinero o los bienes que los socios pusieron en la empresa.',
  'Capital fijo': 'La parte del capital que está en el acta de la empresa y no cambia sin un trámite.',
  'Resultado de ejercicios anteriores': 'Lo ganado o perdido en años pasados que sigue en la empresa.',
  'Utilidad de ejercicios anteriores': 'Ganancias de años pasados que los socios no han retirado.',

  // Estado de resultados
  Ventas: 'Todo lo que se vendió, sin impuestos.',
  'Ventas tasa 16%': 'Ventas a las que se les cobró 16% de IVA. El importe no incluye el IVA.',
  'Ventas tasa 8%': 'Ventas a las que se les cobró 8% de IVA, la tasa de la frontera. El importe no incluye el IVA.',
  'Ventas tasa 0%': 'Ventas que no cobran IVA porque su tasa es cero, como frutas y verduras frescas.',
  'Devoluciones y descuentos': 'Lo que se le regresó o rebajó a los clientes. Se resta de las ventas.',
  'Devoluciones y descuentos sobre ventas': 'Lo que se le regresó o rebajó a los clientes. Se resta de las ventas.',
  'Notas de crédito': 'Documentos que bajan lo que debe un cliente por una devolución o un descuento.',
  'Ventas netas': 'Las ventas ya sin devoluciones ni descuentos.',
  'Costo de ventas': 'Lo que costó la mercancía que se vendió.',
  Compras: 'La mercancía que se compró para vender, sin impuestos.',
  'Compras tasa 16%': 'Mercancía por la que se pagó 16% de IVA. El importe no incluye el IVA.',
  'Compras tasa 8%': 'Mercancía por la que se pagó 8% de IVA, la tasa de la frontera. El importe no incluye el IVA.',
  'Compras tasa 0%': 'Mercancía que no paga IVA porque su tasa es cero, como frutas y verduras frescas.',
  'Gastos de importación': 'Lo que cuesta traer la mercancía de otro país: aduana, fletes y trámites.',
  'Utilidad bruta': 'Lo que queda de las ventas después de pagar la mercancía. Todavía faltan los gastos.',
  'Gastos de operación': 'Lo que cuesta tener abierto el negocio: sueldos, renta, luz, gasolina.',
  'Gastos generales': 'Gastos del día a día que no son mercancía.',
  'Sueldos y salarios': 'Lo que ganaron los empleados en el periodo.',
  Renta: 'Lo que se paga por usar un local, bodega u oficina.',
  Combustibles: 'Gasolina, diésel y gas de los vehículos y equipos.',
  'Luz, agua y teléfono': 'Recibos de los servicios del negocio.',
  'Otros gastos generales': 'Gastos del negocio que no caben en las demás cuentas.',
  'Cuotas al IMSS e Infonavit': 'Lo que paga la empresa por el seguro social y la vivienda de sus empleados.',
  'Mantenimiento de vehículos': 'Servicios, llantas y reparaciones de los vehículos.',
  'Depreciación contable': 'El valor que pierden los bienes por uso. Es un gasto aunque no salga dinero.',
  'Depreciación del ejercicio': 'El desgaste de los bienes en este año. Una parte de lo que costaron se pasa a gasto cada mes.',
  'Utilidad de operación': 'Lo que deja el negocio por sí solo, antes de intereses, comisiones del banco e impuestos.',
  'Productos financieros': 'Dinero que se gana por el dinero mismo: intereses a favor o un cambio de dólar que convino.',
  'Utilidad cambiaria': 'Lo que se ganó porque el dólar cambió entre la compra o venta y el pago.',
  'Gastos financieros': 'Lo que cuesta usar dinero del banco: intereses, comisiones y pérdidas por el dólar.',
  'Pérdida cambiaria': 'Lo que se perdió porque el dólar cambió entre la compra o venta y el pago.',
  'Comisiones bancarias': 'Lo que cobra el banco por terminales, transferencias y manejo de cuenta.',
  'Otros ingresos': 'Dinero que entró por algo distinto a las ventas del negocio, como vender un vehículo usado.',
  'Otros productos': 'Ingresos que no vienen de las ventas del negocio.',
  'Otros gastos': 'Gastos que no son parte normal del negocio.',
  'Diferencias por redondeo': 'Centavos que sobran o faltan al redondear impuestos y totales.',
  'Utilidad antes de impuestos': 'La ganancia antes de restar el impuesto sobre la renta.',
  'Impuestos a la utilidad': 'El impuesto que se paga por haber ganado dinero.',
  'Impuesto sobre la renta': 'El impuesto sobre la ganancia de la empresa. Se adelanta una parte cada mes y se ajusta al final del año.',
  'Utilidad neta': 'Lo que de verdad ganó la empresa, ya con todos los costos, gastos e impuestos registrados.',
  '% ventas': 'Cuánto representa cada renglón de las ventas netas. Un 20% son 20 centavos de cada peso vendido.',

  // Balanza y movimientos
  Cuenta: 'Cada «cajón» donde se acomoda el dinero: caja, bancos, clientes, ventas, gastos.',
  'Saldo inicial': 'Lo que tenía la cuenta al empezar el periodo.',
  'Saldo final': 'Lo que quedó en la cuenta al terminar el periodo.',
  Saldo: 'Cuánto lleva la cuenta después de cada movimiento.',
  Cargos: 'Lo que se anota del lado izquierdo de una cuenta. Sube lo que se tiene y los gastos; baja las deudas.',
  Abonos: 'Lo que se anota del lado derecho de una cuenta. Sube las deudas y las ventas; baja lo que se tiene.',
  'Saldos deudores': 'La suma de las cuentas con más cargos que abonos, como bancos y gastos. Debe ser igual a los saldos acreedores.',
  'Saldos acreedores': 'La suma de las cuentas con más abonos que cargos, como deudas y ventas. Debe ser igual a los saldos deudores.',
  'Sumas iguales': 'El total de cargos y el de abonos. Si no son iguales, hay una póliza mal hecha.',

  // Pólizas
  Póliza: 'El registro de una operación: qué pasó, qué día y qué cuentas se movieron.',
  Ingresos: 'Pólizas de dinero que entró, como el cobro a un cliente.',
  Egresos: 'Pólizas de dinero que salió, como el pago a un proveedor.',
  Diario: 'Pólizas donde no se movió dinero en ese momento, como una venta a crédito.',
  Borradores: 'Pólizas listas que alguien debe revisar. No cuentan en los reportes hasta que se contabilizan.',
  'Sin póliza': 'Ventas, cobros, compras o pagos del mes que todavía no están en la contabilidad.',
  'Estado de la póliza': 'Borrador: falta revisarla. Contabilizada: ya cuenta en los reportes. Cancelada: ya no cuenta.',

  // Facturas recibidas
  'Por registrar': 'Facturas de gastos que ya llegaron del SAT y aún no están en la contabilidad.',
  'Con póliza': 'Facturas que ya tienen su registro en la contabilidad.',
  'De Compras': 'Facturas de mercancía. Se capturan en el módulo de Compras y de ahí pasan solas a la contabilidad.',
  'Tipo de comprobante': 'Factura: lo que cobró el proveedor. Nota de crédito: lo que rebajó. Complemento de pago: confirma que recibió el dinero.',
  'Estado de la factura': 'Por registrar: falta su póliza. De Compras: se captura en ese módulo. Con póliza: ya está en la contabilidad.',
  Otras: 'Comprobantes de pago, notas de crédito y facturas que se descartaron.',

  // Bancos
  'Falta su póliza': 'El cobro o el pago ya está capturado en el sistema, pero todavía no llega a la contabilidad.',
  'No está en el sistema': 'El banco lo tiene y el sistema no. Suele ser una comisión, un impuesto o un pago sin capturar.',
  'No aparece en el banco': 'Pólizas que mueven esta cuenta y que no salen en el estado de cuenta. Puede ser un pago que aún no se cobra.',
  'Saldo del banco': 'El último saldo que trae el archivo que subiste.',
  'Saldo en contabilidad': 'Lo que hay en la cuenta de banco según las pólizas, contando los borradores.',
  Depósitos: 'Dinero que entró a la cuenta de banco.',
  Retiros: 'Dinero que salió de la cuenta de banco.',

  // Por pagar
  'Por pagar': 'Todo lo que se debe a proveedores: compras recibidas y gastos facturados sin pagar.',
  Vencido: 'Lo que ya pasó su fecha de pago.',
  'Vence en 10 días': 'Lo que hay que pagar en los próximos 10 días.',
  'De contado sin pagar': 'Facturas que el proveedor marcó como pagadas de contado. Se pagan el mismo mes; si no, pide que la cambie a crédito.',
  'Contabilidad dice': 'Lo que se le debe a ese proveedor según las pólizas. Si no coincide, falta una póliza o sobra un pago.',

  // Devolución de IVA
  Pagos: 'Pagos del mes que llevan IVA. Cada uno necesita sus papeles para pedir la devolución.',
  Completos: 'Pagos que ya tienen póliza, factura, complemento si hace falta y comprobante del banco.',
  'IVA pagado en el mes': 'El IVA de los pagos de este mes. Es el que se puede pedir que devuelvan.',
  Factura: 'El XML que mandó el proveedor. Llega solo del SAT o se sube aquí.',
  Complemento: 'Solo en facturas a crédito: el documento con el que el proveedor confirma que recibió el pago.',
  Comprobante: 'El recibo de la transferencia que da el banco.',

  // Catálogo de cuentas
  'Tipo de cuenta': 'Dice qué guarda la cuenta: algo que se tiene, algo que se debe, lo de los dueños, ventas o gastos.',
  Naturaleza: 'De qué lado crece la cuenta. Deudora: sube con cargos, como bancos. Acreedora: sube con abonos, como ventas.',
  'Estado de resultados': 'En qué parte del reporte de ganancias aparece. Con guion, la cuenta va en el balance general.',
  'Código SAT': 'El número con el que el SAT identifica esa cuenta. Va en los archivos que se le envían.',

  // IVA y cierre
  'IVA cobrado': 'El IVA que los clientes ya pagaron en el mes.',
  'IVA pagado': 'El IVA que ya se pagó a los proveedores en el mes.',
  'IVA a cargo': 'Se cobró más IVA del que se pagó. La diferencia se le paga al SAT.',
  'Diferencia de IVA': 'IVA cobrado menos IVA pagado.',
  'Resultado de IVA': 'A cargo: hay que pagarle al SAT. A favor: se pagó de más y se puede descontar después.',
  Retenciones: 'Impuestos que se descuentan al pagar sueldos, renta u honorarios, y que la empresa le entrega al SAT.',
  'Siguiente fecha': 'El último día para la próxima declaración que falta presentar.',
  'IVA que cobraste a clientes': 'Solo cuenta lo que ya te pagaron, no lo que está a crédito.',
  'Menos IVA que pagaste': 'El IVA de facturas de proveedores que ya se pagaron. Se resta del que cobraste.',
  'Menos saldo a favor de otros meses': 'IVA que se pagó de más en meses anteriores y se usa ahora.',
  'A favor para los siguientes meses': 'Lo que sobró de IVA a favor. Se podrá restar después.',
  'Coeficiente de utilidad': 'Cuánto se ganó por cada peso vendido el año pasado. Con 0.05 fueron 5 centavos. Lo da el contador.',
  'Menos pérdidas de otros años': 'Si la empresa perdió dinero antes, eso baja la ganancia sobre la que se calcula el impuesto.',
  'Se supone que ganaste': 'Una estimación: ventas del año por la ganancia de cada peso, menos pérdidas anteriores.',
  'El 30% de eso': 'El 30% es la tasa del impuesto sobre la renta para empresas.',
  'Menos lo que ya adelantaste': 'Pagos de este impuesto que ya se hicieron en los meses anteriores del año.',
  'Tipo de operación': 'Qué se le pagó al proveedor: servicios profesionales, renta u otra cosa.',
  'Base con IVA': 'Lo que se pagó antes de IVA, en compras que sí llevan 16% u 8%.',
  'Tasa 0% y exento': 'Lo que se pagó en compras que no cobran IVA.',
};

const normalize = (name: string): string => name.trim().toLowerCase();
const BY_NAME = new Map(Object.entries(TERMS).map(([name, text]) => [normalize(name), text]));

export const explain = (name: string): string | null => BY_NAME.get(normalize(name)) ?? null;

/** Agrega la «i» a los números de arriba según su etiqueta. */
export const withInfo = (items: StatStripItem[]): StatStripItem[] =>
  items.map((item) => ({ ...item, info: explain(item.label) }));
