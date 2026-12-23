export type StartHelpTopic = 'cost' | 'parties' | 'numbering';

export interface StartHelp {
  title: string;
  /** Qué define la decisión. */
  lead: string;
  options: Array<{ name: string; text: string; fits: string }>;
  example?: { intro: string; columns: [string, string]; rows: Array<[string, string, string]>; note: string };
  /** Si se puede cambiar después. */
  later: string;
}

/** Explicación de cada decisión de la pantalla inicial de Contabilidad. */
export const START_HELP: Record<StartHelpTopic, StartHelp> = {
  cost: {
    title: 'Registro del costo',
    lead: 'Define en qué momento una compra se convierte en costo y, por lo tanto, cómo se calcula la utilidad de cada mes.',
    options: [
      {
        name: 'Las compras van directo al costo',
        text: 'Todo lo comprado en el mes se registra como costo de ese mes, se haya vendido o no.',
        fits: 'Producto perecedero o de alta rotación, que casi siempre se vende el mismo mes.',
      },
      {
        name: 'Las compras van al inventario',
        text: 'La compra se registra como inventario y pasa al costo hasta que se vende.',
        fits: 'Producto que permanece en almacén, con existencias y costos bien controlados.',
      },
    ],
    example: {
      intro: 'Compras mercancía por $100,000 y en el mes vendes la mitad en $80,000.',
      columns: ['Directo al costo', 'Al inventario'],
      rows: [
        ['Ventas', '$80,000', '$80,000'],
        ['Costo', '$100,000', '$50,000'],
        ['Resultado del mes', '−$20,000', '$30,000'],
      ],
      note: 'Al vender la otra mitad, la utilidad total es la misma en ambos casos; solo cambia el mes en que se refleja.',
    },
    later: 'Sí, en Configuración. Aplica a las pólizas que se generen a partir del cambio.',
  },
  parties: {
    title: 'Clientes y proveedores',
    lead: 'Define con qué detalle aparecen los saldos por cobrar y por pagar en el catálogo de cuentas.',
    options: [
      {
        name: 'Una subcuenta por cada uno',
        text: 'Cada cliente y proveedor tiene su propia cuenta, que se crea sola al generar pólizas.',
        fits: 'Se necesita consultar en la contabilidad el saldo de cada cliente o proveedor.',
      },
      {
        name: 'Una sola cuenta para todos',
        text: 'Los movimientos se concentran en una cuenta de clientes y una de proveedores. El nombre queda en cada movimiento.',
        fits: 'Se prefiere un catálogo corto y basta con el saldo total.',
      },
    ],
    later: 'Sí, en Configuración, por separado para clientes y para proveedores.',
  },
  numbering: {
    title: 'Numeración de pólizas',
    lead: 'Define cuándo vuelve a 1 el número consecutivo de las pólizas. Cada tipo (ingresos, egresos y diario) lleva el suyo. No afecta los importes.',
    options: [
      {
        name: 'Cada mes',
        text: 'La numeración empieza en 1 al inicio de cada mes: Ingresos 1 de enero, Ingresos 1 de febrero.',
        fits: 'Las pólizas se revisan y archivan por mes.',
      },
      {
        name: 'Cada año',
        text: 'La numeración sigue de enero a diciembre y empieza en 1 cada año.',
        fits: 'Se prefiere que un número de póliza no se repita durante el año.',
      },
    ],
    later: 'No. Queda fija al contabilizar la primera póliza. Confírmala antes con tu contador.',
  },
};
