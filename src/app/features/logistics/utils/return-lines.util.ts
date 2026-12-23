import { DeliveryStop, PendingAction, StopDeliveryReason } from '../models/delivery.model';
import { DeliveryLineDraft, returnedOf } from './delivery-lines.util';

/** Lo que bodega contesta de un producto al regresar la unidad. */
export interface ReturnLineDraft extends DeliveryLineDraft {
  /** De lo que regresa, cuánto es merma. */
  damaged: number;
  action: PendingAction | null;
}

export interface ReturnAnswer {
  delivered: number;
  /** null = todo lo que regresa. */
  damaged: number | null;
  reason: StopDeliveryReason;
  notes: string;
  action: PendingAction | null;
}

/** Lo ya aprobado o, si no, lo que reportó el chofer. */
export function returnLineDrafts(stop: DeliveryStop): ReturnLineDraft[] {
  return stop.lines.map((line) => {
    const approved = line.delivered_quantity != null && !!stop.approved_status;
    const delivered = approved
      ? line.delivered_quantity!
      : line.reported_delivered_quantity ?? (stop.delivery_status === 'not_delivered' ? 0 : line.ordered_quantity);
    const draft: ReturnLineDraft = {
      sales_order_detail_id: line.sales_order_detail_id,
      product_name: line.product_name,
      uom_name: line.uom_name,
      ordered: line.ordered_quantity,
      delivered,
      reason: null,
      notes: '',
      damaged: 0,
      action: null,
    };
    const returned = returnedOf(draft);
    if (returned <= 0) return draft;
    draft.reason = line.approved_reason ?? line.reported_reason ?? stop.delivery_reason;
    draft.notes = (line.approved_reason ? line.approved_notes : line.reported_notes) ?? '';
    draft.damaged = approved ? line.returned_damaged_quantity ?? 0 : draft.reason === 'damaged' ? returned : 0;
    draft.action = approved ? line.pending_action ?? null : null;
    return draft;
  });
}

export function completeLine(line: ReturnLineDraft): ReturnLineDraft {
  return { ...line, delivered: line.ordered, reason: null, notes: '', damaged: 0, action: null };
}

export function answerLine(line: ReturnLineDraft, answer: ReturnAnswer): ReturnLineDraft {
  const next = { ...line, delivered: answer.delivered, reason: answer.reason, notes: answer.notes, action: answer.action };
  const returned = returnedOf(next);
  return { ...next, damaged: Math.min(answer.damaged ?? returned, returned) };
}

/** Ya se sabe por qué no se entregó y, si aplica, si se lleva después. */
export function answered(line: ReturnLineDraft, asksNext: boolean): boolean {
  return returnedOf(line) <= 0 || !asksNext || (!!line.reason && !!line.action);
}
