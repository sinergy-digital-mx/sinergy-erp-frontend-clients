/** Contratos de Envío de listas (`/tenant/price-updates/lists`). */

import { PriceListOption } from './price-list-version.model';

export type FileFormat = 'pdf' | 'xlsx';
/** `both` = sin preferencia. */
export type FormatFile = FileFormat | 'both';

export interface VersionRef {
  id: string;
  name: string;
}

/** Tarjeta de una lista: siempre los precios en uso, haya o no borrador. */
export interface PriceListCard extends PriceListOption {
  product_count: number;
  customer_count: number;
  /** Clientes con la lista y sin correo. */
  missing_email: number;
  /** Versión de la que salen los precios en uso; null = de ninguna. */
  version: (VersionRef & { number: number; valid_from: string | null; valid_to: string | null; expired: boolean }) | null;
  /** Borrador que está cambiando esta lista. */
  draft: (VersionRef & { scheduled_for: string | null }) | null;
  last_sent_at: string | null;
  /** Clientes que ya recibieron los precios en uso. */
  sent_count: number;
  has_format: boolean;
  format_file: FormatFile | null;
  /** Clientes con formato propio en esta lista. */
  customer_formats: number;
}

export interface Recipient {
  customer_id: string;
  name: string;
  email: string | null;
  additional_email: string | null;
  assigned: boolean;
  last_sent_at: string | null;
  /** Ya se le mandaron los precios en uso. */
  is_current: boolean;
  /** Archivo que pide su propio formato; null = no tiene formato propio en esta lista. */
  format_file: FormatFile | null;
}

export interface SendLog {
  id: string;
  price_list_id: string;
  price_list_name: string | null;
  version_name: string | null;
  customer_id: string | null;
  customer_name: string | null;
  channel: 'email' | 'download';
  formats: string;
  to_email: string | null;
  subject: string | null;
  status: 'sent' | 'failed';
  error_message: string | null;
  sent_by_name: string | null;
  sent_at: string;
}

export interface SendResult {
  sent: number;
  failed: number;
  results: Array<{ email: string; customer_id: string | null; status: 'sent' | 'failed'; error: string | null }>;
}

/** Formato que arma la IA. La pantalla solo lo guarda y lo regresa; el servidor lo revisa. */
export interface PriceListLayout {
  file: FormatFile;
  [key: string]: unknown;
}

export interface PriceListFormat {
  /** null = formato general de la lista. */
  customer_id: string | null;
  customer_name: string | null;
  layout: PriceListLayout;
  instructions: string | null;
  sample_name: string | null;
  updated_at: string;
  updated_by_name: string | null;
}

export interface PreviewCell {
  text: string;
  value: number | null;
}

/** Lo que va a decir el archivo, con los precios en uso (primeros renglones). */
export interface PriceListPreview {
  orientation: 'portrait' | 'landscape';
  title: string;
  header_lines: string[];
  show_logo: boolean;
  columns: Array<{ title: string; width: number; align: 'left' | 'center' | 'right'; bold: boolean }>;
  tables_per_row: 1 | 2;
  groups: Array<{ title: string | null; rows: PreviewCell[][] }>;
  notes: string[];
  style: {
    header_fill: string;
    header_text: string;
    group_fill: string;
    group_text: string;
    borders: 'none' | 'horizontal' | 'all';
    zebra: boolean;
    font_size: number;
  };
  product_count: number;
  omitted_count: number;
}

export interface FormatPreview {
  layout: PriceListLayout;
  preview: PriceListPreview;
}
