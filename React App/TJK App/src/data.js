import books from './components/books.json'
import users from './components/users.json'

export const initialProducts = books.map((book) => ({
	...book,
	id: String(book.id),
	price: Number(book.price),
	genres: book.genres ?? (book.genre ? [book.genre] : []),
}))

export const initialUsers = users.map((user) => ({
	...user,
	purchaseHistory: (user.purchaseHistory ?? []).map((order) => {
		const items = (order.items ?? []).map((item) => ({
			...item,
			productId: String(item.productId),
			quantity: Number(item.quantity),
			unitPrice: Number(item.unitPrice),
		}))

		return {
			...order,
			orderId: order.orderId ?? order.Id,
			items,
			total: Number(order.total ?? items.reduce(
				(total, item) => total + item.unitPrice * item.quantity,
				0,
			)),
		}
	}),
}))
