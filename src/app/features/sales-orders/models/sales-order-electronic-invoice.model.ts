export type InvoiceStampStatus =
  | 'pending'
  | 'pending_stamp'
  | 'stamped'
  | 'stamp_error'
  | 'cancel_pending'
  | 'cancelled'
  | string;

export type InvoiceSatStatus = 'Vigente' | 'Cancelado' | string;

export interface FinkokIncidencia {
  code?: string;
  message?: string;
}

export interface SalesOrderElectronicInvoice {
  id: string;
  sales_order_id?: string;
  uuid?: string | null;
  series?: string | null;
  folio?: string | null;
  tipo_comprobante?: string | null;
  invoice_role?: string | null;
  related_invoice_id?: string | null;
  relation_type?: string | null;
  subtotal?: string | number | null;
  total?: string | number;
  stamp_status?: InvoiceStampStatus;
  sat_status?: InvoiceSatStatus;
  sat_es_cancelable?: string | null;
  sat_estatus_cancelacion?: string | null;
  sat_codigo_estatus?: string | null;
  stamped_at?: string | null;
  sat_last_sync_at?: string | null;
  xml_stamped?: string | null;
  xml_unsigned?: string | null;
  stamp_error_message?: string | null;
  issued_at?: string | null;
  status?: string | null;
  metadata?: {
    finkok_incidencias?: FinkokIncidencia[];
    finkok_environment?: 'demo' | 'production' | string;
    [key: string]: unknown;
  };
}

export interface SalesOrderPaymentComplement {
  id: string;
  uuid?: string | null;
  stamp_status?: string;
  sat_status?: string | null;
  stamped_at?: string | null;
  amount?: number;
}

export interface SalesOrderPaymentComplementStatus {
  paid: boolean;
  can_generate: boolean;
  reason: string | null;
  payment_complement: SalesOrderPaymentComplement | null;
  related_environment?: 'demo' | 'production' | null;
}

export interface StampSalesOrderInvoicePayload {
  xml: string;
  series?: string;
  folio?: string;
  certificate_serial?: string;
  environment: 'demo' | 'production';
}

export interface CancelSalesOrderInvoicePayload {
  motivo: '01' | '02' | '03' | '04';
  folio_sustitucion?: string;
}

export interface SalesOrderInvoicePdfResponse {
  signedUrl: string;
  fileName?: string;
  preview?: boolean;
}

export interface FinkokConfiguration {
  finkok_username?: string;
  environment?: 'demo' | 'production' | string;
  is_active?: number | boolean;
  has_password?: boolean;
  last_connection_test_status?: string | null;
}

export type { FinkokConfigurationsResponse, FinkokEnvironment } from '../../settings/models/finkok-configuration.model';
export {
  getFinkokEnvironmentConfig,
  hasFinkokCredentials,
  hasFinkokEnvironmentCredentials,
} from '../../settings/models/finkok-configuration.model';

export function isLocalStampHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

export function defaultStampEnvironment(): 'demo' | 'production' {
  // Por ahora el timbrado abre en demo. Producción se elige a mano.
  return 'demo';
}

export interface InvoiceValidationIssue {
  id: string;
  message: string;
  actionLabel?: string;
  action?: 'finkok' | 'fiscal' | 'customer' | 'xml';
}

export const CFDI_USO_OPTIONS = [
  { id: 'G01', name: 'G01 - Adquisición de mercancías' },
  { id: 'G02', name: 'G02 - Devoluciones, descuentos o bonificaciones' },
  { id: 'G03', name: 'G03 - Gastos en general' },
  { id: 'I01', name: 'I01 - Construcciones' },
  { id: 'I02', name: 'I02 - Mobiliario y equipo de oficina' },
  { id: 'I03', name: 'I03 - Equipo de transporte' },
  { id: 'I04', name: 'I04 - Equipo de cómputo' },
  { id: 'I08', name: 'I08 - Otra maquinaria y equipo' },
  { id: 'D01', name: 'D01 - Honorarios médicos' },
  { id: 'D10', name: 'D10 - Pagos por servicios educativos' },
  { id: 'S01', name: 'S01 - Sin efectos fiscales' },
  { id: 'CP01', name: 'CP01 - Pagos' },
  { id: 'CN01', name: 'CN01 - Nómina' },
];

export const CFDI_FORMA_PAGO_OPTIONS = [
  { id: '01', name: '01 - Efectivo' },
  { id: '02', name: '02 - Cheque nominativo' },
  { id: '03', name: '03 - Transferencia electrónica' },
  { id: '04', name: '04 - Tarjeta de crédito' },
  { id: '28', name: '28 - Tarjeta de débito' },
  { id: '99', name: '99 - Por definir' },
];

export type CfdiRegimenPerson = 'fisica' | 'moral' | 'both';

export const CFDI_REGIMEN_RECEPTOR_OPTIONS: Array<{
  id: string;
  name: string;
  person: CfdiRegimenPerson;
}> = [
  { id: '601', name: '601 - General de Ley Personas Morales', person: 'moral' },
  { id: '603', name: '603 - Personas Morales con Fines no Lucrativos', person: 'moral' },
  { id: '605', name: '605 - Sueldos y Salarios e Ingresos Asimilados a Salarios', person: 'fisica' },
  { id: '606', name: '606 - Arrendamiento', person: 'fisica' },
  { id: '607', name: '607 - Enajenación o Adquisición de Bienes', person: 'fisica' },
  { id: '608', name: '608 - Demás ingresos', person: 'fisica' },
  { id: '610', name: '610 - Residentes en el Extranjero sin Establecimiento Permanente en México', person: 'both' },
  { id: '611', name: '611 - Ingresos por Dividendos (socios y accionistas)', person: 'fisica' },
  { id: '612', name: '612 - Personas Físicas con Actividades Empresariales y Profesionales', person: 'fisica' },
  { id: '614', name: '614 - Ingresos por intereses', person: 'fisica' },
  { id: '615', name: '615 - Régimen de los ingresos por obtención de premios', person: 'fisica' },
  { id: '616', name: '616 - Sin obligaciones fiscales', person: 'fisica' },
  { id: '620', name: '620 - Sociedades Cooperativas de Producción que optan por diferir sus ingresos', person: 'moral' },
  { id: '621', name: '621 - Incorporación Fiscal', person: 'fisica' },
  { id: '622', name: '622 - Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras', person: 'moral' },
  { id: '623', name: '623 - Opcional para Grupos de Sociedades', person: 'moral' },
  { id: '624', name: '624 - Coordinados', person: 'moral' },
  { id: '625', name: '625 - Actividades Empresariales con ingresos a través de Plataformas Tecnológicas', person: 'fisica' },
  { id: '626', name: '626 - Régimen Simplificado de Confianza', person: 'both' },
];

export function regimenOptionsForPerson(kind: 'fisica' | 'moral' | null) {
  if (!kind) return CFDI_REGIMEN_RECEPTOR_OPTIONS;
  return CFDI_REGIMEN_RECEPTOR_OPTIONS.filter((option) => option.person === 'both' || option.person === kind);
}

export const CFDI_CANCEL_MOTIVO_OPTIONS = [
  { id: '01', name: '01 - Comprobante emitido con errores con relación' },
  { id: '02', name: '02 - Comprobante emitido con errores sin relación' },
  { id: '03', name: '03 - No se llevó a cabo la operación' },
  { id: '04', name: '04 - Operación nominativa en factura global' },
];
