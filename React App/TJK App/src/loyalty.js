export function calculatePointsForPurchase(subtotal) {
	return Math.floor(Math.round(subtotal * 100) / 1000)
}

export function getOrderLoyaltyPoints(order) {
	if (Number.isFinite(order.pointsEarned)) {
		return order.pointsEarned
	}

	const eligibleTotal = Math.max(0, Number(order.total) - Number(order.shippingCost ?? 0))
	return Math.floor(Math.round(eligibleTotal * 100) / 1000)
}

export function getLoyaltyBalance(orders) {
	return orders.reduce((total, order) => total + getOrderLoyaltyPoints(order), 0)
}
