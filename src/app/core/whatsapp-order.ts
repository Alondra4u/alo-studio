import { CartLine } from '../models/cart';
import { APP_CONFIG } from './config';

/** Largo máximo de la dirección de WhatsApp; más allá puede fallar en algunos dispositivos. */
export const MAX_WHATSAPP_URL_LENGTH = 3500;

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

export interface OrderSummary {
  lines: CartLine[];
  customerName: string;
  notes: string;
  totalPieces: number;
  total: number;
  totalSavings: number;
}

function cleanText(value: string, maxLength: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function pieceWord(line: CartLine, count: number): string {
  const noun = line.product.personalizationType === 'per_character' ? 'tecla' : 'pieza';
  return count === 1 ? noun : `${noun}s`;
}

function describeLine(line: CartLine, index: number): string {
  const rows = [`${index + 1}. ${line.product.name}`];

  // Productos por presentación: precio fijo por presentación.
  if (line.variant) {
    rows.push(`   Presentación: ${line.variant.name}`);
    rows.push(
      `   ${line.quantity} × ${money.format(line.unitPrice)} = ${money.format(line.subtotal)}`,
    );
    return rows.join('\n');
  }

  if (line.customText) {
    rows.push(`   ${line.product.personalizationLabel ?? 'Nombre'}: ${line.customText}`);
  }
  if (line.product.personalizationType === 'per_character' && line.quantity > 1) {
    rows.push(`   ${line.quantity} copias de ${line.piecesPerUnit} teclas`);
  }

  const priceType = line.priceType === 'mayoreo' ? 'mayoreo' : 'precio normal';
  rows.push(
    `   ${line.pieces} ${pieceWord(line, line.pieces)} × ${money.format(line.unitPrice)} ` +
      `(${priceType}) = ${money.format(line.subtotal)}`,
  );

  return rows.join('\n');
}

/** Arma el texto del pedido que se enviará por WhatsApp. */
export function buildOrderMessage(order: OrderSummary): string {
  const name = cleanText(order.customerName, 40);
  const notes = cleanText(order.notes, 300);

  const parts: string[] = [`¡Hola! Quiero hacer un pedido en ${APP_CONFIG.brandName}.`];

  if (name) parts.push(`*Nombre:* ${name}`);
  parts.push(`*Pedido:*\n${order.lines.map(describeLine).join('\n\n')}`);
  if (notes) parts.push(`*Notas:* ${notes}`);

  const totals = [`*Total de piezas:* ${order.totalPieces}`];
  if (order.totalSavings > 0) {
    totals.push(`Ahorro por mayoreo: ${money.format(order.totalSavings)}`);
  }
  totals.push(`*Total:* ${money.format(order.total)}`);
  parts.push(totals.join('\n'));

  return parts.join('\n\n');
}

/** Dirección que abre WhatsApp con el mensaje ya escrito. */
export function buildWhatsappUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}