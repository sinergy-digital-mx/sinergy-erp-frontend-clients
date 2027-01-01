import { MadereriaInventoryImportResult } from '../models/madereria-inventory-import.model';

type Sheet = { name: string; headers: string[]; widths: number[]; rows: (string | number | null)[][] };

/** Lo que pasó en la importación, en un Excel con una hoja por tema. Solo salen las hojas con datos. */
export function importResultSheets(result: MadereriaInventoryImportResult): Sheet[] {
  const errors = (result.errors ?? []).map((item) =>
    typeof item === 'string'
      ? [null, null, item]
      : [item.row_number ?? null, item.sku ?? null, item.message ?? item.reason ?? null],
  );
  const sheets: Sheet[] = [
    {
      name: 'Productos creados',
      headers: ['Fila', 'Código', 'Descripción', 'Unidad', 'Clave SAT', 'Precio', 'Costo', 'Cantidad'],
      widths: [8, 18, 48, 16, 12, 12, 12, 12],
      rows: result.products_created.map((p) => [p.row_number, p.sku, p.name, p.uom, p.sat_clave, p.price, p.cost, p.quantity]),
    },
    {
      name: 'Sin existencia',
      headers: ['Fila', 'Código', 'Motivo'],
      widths: [8, 18, 48],
      rows: result.skipped.map((row) => [row.row_number, row.sku, row.reason]),
    },
    { name: 'Errores', headers: ['Fila', 'Código', 'Motivo'], widths: [8, 18, 60], rows: errors },
  ];
  return sheets.filter((sheet) => sheet.rows.length > 0);
}

export async function downloadImportResult(result: MadereriaInventoryImportResult): Promise<void> {
  const loaded = await import('exceljs');
  const ExcelJS = (loaded.default ?? loaded) as typeof import('exceljs');
  const workbook = new ExcelJS.Workbook();
  for (const data of importResultSheets(result)) {
    const sheet = workbook.addWorksheet(data.name, { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.addRow(data.headers).font = { bold: true };
    data.widths.forEach((width, i) => (sheet.getColumn(i + 1).width = width));
    data.rows.forEach((row) => sheet.addRow(row));
  }
  const url = URL.createObjectURL(
    new Blob([await workbook.xlsx.writeBuffer()], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `importacion-${result.warehouse_name || 'almacen'}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
