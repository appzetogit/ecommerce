/** What a customer kept of an order, and what they paid for it. Pure: no database. */

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const keyOf = (id, variantId) => `${id}|${variantId || ''}`;

/**
 * One row per product and variant, with the units handed back at the door
 * (trial) or through `returns` taken off. A replaced item still counts as kept.
 */
export function keptLines(order, returns = []) {
    const lines = new Map();
    for (const i of order.items || []) {
        const key = keyOf(i.itemId, i.variantId);
        const line = lines.get(key) || {
            productId: String(i.itemId), variantId: String(i.variantId || ''), variantName: i.variantName || '',
            name: i.name, image: i.image || '', quantity: 0, value: 0,
        };
        line.quantity += Number(i.quantity) || 0;
        line.value += (Number(i.price) || 0) * (Number(i.quantity) || 0);
        lines.set(key, line);
    }
    const back = [
        ...(order.trial?.returnedItems || []),
        ...returns.filter((r) => !['rejected', 'replaced'].includes(r.status)).flatMap((r) => r.items || []),
    ];
    for (const b of back) {
        const line = lines.get(keyOf(b.itemId, b.variantId));
        if (!line || line.quantity <= 0) continue;
        const left = Math.max(0, line.quantity - (Number(b.quantity) || 0));
        line.value = (line.value * left) / line.quantity;
        line.quantity = left;
    }
    // Coupon and coins are spread over the goods by value; tax and fees earn nothing.
    const p = order.pricing || {};
    const goods = (order.items || []).reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 0), 0);
    const subtotal = Number(p.subtotal) || goods;
    const coins = Number(order.coinsDiscount) || 0;
    const gross = (Number(p.total) || 0) + coins;
    const paidShare = (subtotal > 0 ? Math.max(0, 1 - (Number(p.discount) || 0) / subtotal) : 0) * (gross > 0 ? 1 - Math.min(1, coins / gross) : 1);
    return [...lines.values()].map((l) => ({ ...l, base: round2(l.value * paidShare) }));
}

export const commissionOn = (base, ratePercent) => round2((base * ratePercent) / 100);
