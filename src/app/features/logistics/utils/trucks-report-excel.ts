import { Truck } from '../models/truck.model';

/**
 * Reporte de camiones para llenar a mano: una fila por unidad con los datos que pide la carta porte.
 * Las celdas vacías van en amarillo y la última columna dice qué falta.
 */

interface TruckColumn {
  header: string;
  width: number;
  value: (truck: Truck) => string | number | null;
  /** Si es obligatorio para carta porte, la celda vacía se marca. */
  required?: boolean;
}

const COLUMNS: TruckColumn[] = [
  { header: 'Unidad', width: 28, value: (t) => t.name || null, required: true },
  { header: 'Placa', width: 12, value: (t) => t.placa || null, required: true },
  { header: 'Año (4 dígitos)', width: 10, value: (t) => t.anio || null, required: true },
  { header: 'Número de serie (VIN)', width: 22, value: (t) => t.serial_number || null },
  { header: 'Permiso SCT (ej. TPAF01)', width: 14, value: (t) => t.permiso_sct || null, required: true },
  { header: 'Número de permiso SCT', width: 20, value: (t) => t.numero_permiso_sct || null, required: true },
  { header: 'Configuración vehicular (ej. C2, VL)', width: 16, value: (t) => t.tipo_auto_transporte || null, required: true },
  {
    header: 'Peso bruto vehicular (toneladas)',
    width: 14,
    value: (t) => (Number(t.peso_bruto_vehicular) > 0 ? Number(t.peso_bruto_vehicular) : null),
    required: true,
  },
  { header: 'Aseguradora resp. civil', width: 22, value: (t) => t.aseguradora_rc || null, required: true },
  { header: 'Póliza resp. civil', width: 18, value: (t) => t.poliza_rc || null, required: true },
  { header: 'Subtipo remolque (si lleva)', width: 14, value: (t) => t.subtipo_remolque1 || null },
  { header: 'Placa remolque (si lleva)', width: 14, value: (t) => t.placa_remolque1 || null },
  { header: 'Sucursal', width: 14, value: (t) => t.default_billing_branch_name || null },
  { header: 'GPS (3D Tracking)', width: 24, value: (t) => t.gps_unit_name || (t.gps_unit_uid ? 'Ligado' : null) },
  { header: 'Estatus', width: 10, value: (t) => (t.status === 'active' ? 'Activo' : 'Inactivo') },
  {
    header: 'Falta para carta porte',
    width: 60,
    value: (t) => (t.carta_porte_missing?.length ? t.carta_porte_missing.join('. ') : 'Completo'),
  },
];

const MISSING_FILL = 'FFFEF3C7';
const HEADER_FILL = 'FF1F2937';

export async function downloadTrucksReportExcel(trucks: Truck[], title = 'Camiones'): Promise<void> {
  const buffer = await buildTrucksReportExcel(trucks, title);
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `camiones-${stamp}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function buildTrucksReportExcel(trucks: Truck[], title = 'Camiones'): Promise<ArrayBuffer> {
  const loaded = await import('exceljs');
  const ExcelJS = (loaded.default ?? loaded) as typeof import('exceljs');
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(title.slice(0, 31), {
    views: [{ state: 'frozen', xSplit: 1, ySplit: 2 }],
  });

  const pending = trucks.filter((t) => t.carta_porte_missing?.length).length;
  sheet.getCell(1, 1).value =
    `${title} · ${trucks.length} unidades · ${pending} con datos faltantes (en amarillo). Llena las celdas y regrésalo.`;
  sheet.getCell(1, 1).font = { bold: true, size: 12 };
  sheet.mergeCells(1, 1, 1, COLUMNS.length);

  const header = sheet.getRow(2);
  COLUMNS.forEach((col, i) => {
    const cell = header.getCell(i + 1);
    cell.value = col.header;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } };
    cell.alignment = { wrapText: true, vertical: 'middle' };
    sheet.getColumn(i + 1).width = col.width;
  });
  header.height = 32;

  const sorted = [...trucks].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'es'));
  sorted.forEach((truck, r) => {
    const row = sheet.getRow(r + 3);
    COLUMNS.forEach((col, i) => {
      const cell = row.getCell(i + 1);
      const value = col.value(truck);
      cell.value = value;
      cell.alignment = { vertical: 'top', wrapText: i === COLUMNS.length - 1 };
      if (col.required && (value === null || value === '')) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MISSING_FILL } };
      }
    });
  });
  sheet.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: COLUMNS.length } };

  return workbook.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}
