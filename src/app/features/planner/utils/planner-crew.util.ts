import { PlannerShipmentCard } from '../models/planner.model';
import { shortPersonName, shortUnitLabel } from '../../logistics/utils/trip-card.util';

/** Encabezado corto del envío: unidad y chofer. El folio del viaje solo va en el detalle (title). */
export interface ShipmentCrew {
  /** Nombre que le pusieron al envío (OTAY, RIO…) o «Envío N». */
  name: string;
  unit: string;
  driver: string;
  hasUnit: boolean;
  hasDriver: boolean;
}

export function shipmentCrew(shipment: PlannerShipmentCard, index: number): ShipmentCrew {
  const unitSource = shipment.truck_label || shipment.truck_name;
  const driverSource = shipment.driver_short || shipment.driver_name;
  return {
    name: shipment.name?.trim() || `Envío ${index + 1}`,
    unit: unitSource ? shortUnitLabel(unitSource) : 'Sin unidad',
    driver: driverSource ? shortPersonName(driverSource) : 'Sin chofer',
    hasUnit: !!unitSource,
    hasDriver: !!driverSource,
  };
}

/** Texto del detalle: unidad completa, chofer, folio y estado del viaje. */
export function shipmentTripHint(shipment: PlannerShipmentCard): string {
  const trip = shipment.shipping_id
    ? `Viaje ${shipment.shipping_folio || ''} · ${shipment.shipping_status || 'Creado'}`.replace('  ', ' ')
    : 'Sin viaje: elige unidad y chofer';
  return [shipment.truck_name || 'Sin unidad', shipment.driver_name || 'Sin chofer', trip].join(' · ');
}
