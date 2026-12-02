import { useState } from 'react'
import { getLoyaltyBalance } from '../loyalty.js'

const registerActions = [
	'Myyntiraportit',
	'Asiakastiedot',
	'Myynti',
	'Palautukset',
	'Asiakasedut',
]
const RETURNS_STORAGE_KEY = 'kirja-kauppa-returns'

function getSavedReturns() {
	try {
		const savedReturns = JSON.parse(window.localStorage.getItem(RETURNS_STORAGE_KEY) ?? '[]')
		return Array.isArray(savedReturns) ? savedReturns : []
	} catch {
		return []
	}
}

const formatPrice = (price) => new Intl.NumberFormat('fi-FI', {
	style: 'currency',
	currency: 'EUR',
}).format(price)

const formatDate = (date) => {
	const timestamp = Date.parse(date)
	return Number.isNaN(timestamp)
		? 'Päivämäärä ei tiedossa'
		: new Intl.DateTimeFormat('fi-FI', { dateStyle: 'medium' }).format(timestamp)
}

const getOrderTimestamp = (order) => {
	const timestamp = Date.parse(order.purchasedAt)
	return Number.isNaN(timestamp) ? 0 : timestamp
}

function getProductCodes(product) {
	return [product.id, product.barcode, product.sku, product.isbn]
		.filter((code) => code !== undefined && code !== null)
		.map((code) => String(code).trim().toLocaleLowerCase('fi-FI'))
}

export default function CashRegisterPage({ users, products, registerSales, onCreateSale }) {
	const [selectedAction, setSelectedAction] = useState('Myyntiraportit')
	const [customerSearch, setCustomerSearch] = useState('')
	const [productQuery, setProductQuery] = useState('')
	const [productMessage, setProductMessage] = useState('')
	const [saleMessage, setSaleMessage] = useState('')
	const [registerCart, setRegisterCart] = useState([])
	const [selectedCustomerId, setSelectedCustomerId] = useState('')
	const [paymentMethod, setPaymentMethod] = useState('kortti')
	const [returns, setReturns] = useState(getSavedReturns)
	const [selectedReturnSaleId, setSelectedReturnSaleId] = useState('')
	const [selectedReturnItemIndex, setSelectedReturnItemIndex] = useState('')
	const [returnQuantity, setReturnQuantity] = useState(1)
	const [refundMethod, setRefundMethod] = useState('kortti')
	const [returnMessage, setReturnMessage] = useState('')
	const productNames = new Map(products.map((product) => [product.id, product.name]))
	const customerSales = users
		.flatMap((user) => (user.purchaseHistory ?? []).map((order) => ({ user, order })))
	const knownSaleIds = new Set(customerSales.map(({ order }) => order.orderId ?? order.Id))
	const guestSales = registerSales
		.filter((sale) => sale?.order && !knownSaleIds.has(sale.order.orderId ?? sale.order.Id))
		.map((sale) => ({
			user: {
				name: sale.customerName ?? 'Käteisasiakas',
				email: sale.customerEmail ?? '',
			},
			order: sale.order,
		}))
	const sales = [...customerSales, ...guestSales]
		.sort((first, second) => getOrderTimestamp(second.order) - getOrderTimestamp(first.order))
	const selectedReturnSale = sales.find(
		({ order }) => String(order.orderId ?? order.Id ?? '') === selectedReturnSaleId,
	)
	const returnableItems = selectedReturnSale
		? (selectedReturnSale.order.items ?? [])
			.map((item, index) => {
				const previouslyReturned = returns
					.filter((record) => record.originalSaleId === selectedReturnSaleId)
					.flatMap((record) => record.items ?? [])
					.filter((returnedItem) => returnedItem.originalItemIndex === index)
					.reduce((total, returnedItem) => total + returnedItem.quantity, 0)
				return {
					item,
					index,
					remainingQuantity: item.quantity - previouslyReturned,
				}
			})
			.filter(({ remainingQuantity }) => remainingQuantity > 0)
		: []
	const selectedReturnItem = returnableItems.find(
		({ index }) => String(index) === selectedReturnItemIndex,
	)
	const refundTotal = selectedReturnItem
		? Math.round(selectedReturnItem.item.unitPrice * returnQuantity * 100) / 100
		: 0
	const normalizedSearch = customerSearch.trim().toLocaleLowerCase('fi-FI')
	const filteredCustomers = users.filter((user) =>
		`${user.name} ${user.email}`.toLocaleLowerCase('fi-FI').includes(normalizedSearch),
	)
	const normalizedProductQuery = productQuery.trim().toLocaleLowerCase('fi-FI')
	const productMatches = normalizedProductQuery
		? products.filter((product) => (
			[product.name, ...getProductCodes(product)]
				.some((value) => String(value).toLocaleLowerCase('fi-FI').includes(normalizedProductQuery))
		)).slice(0, 8)
		: []
	const cartSubtotal = Math.round(
		registerCart.reduce((total, item) => total + item.price * item.quantity, 0) * 100,
	) / 100
	const selectedCustomer = users.find((user) => String(user.id) === selectedCustomerId)
	const customersByLoyalty = users
		.map((user) => ({
			...user,
			loyaltyPoints: getLoyaltyBalance(user.purchaseHistory ?? []),
		}))
		.sort((first, second) => second.loyaltyPoints - first.loyaltyPoints)

	function addProductToSale(product) {
		setRegisterCart((currentItems) => {
			const existingItem = currentItems.find((item) => item.id === product.id)
			return existingItem
				? currentItems.map((item) => (
					item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
				))
				: [...currentItems, { ...product, quantity: 1 }]
		})
		setProductQuery('')
		setProductMessage('')
		setSaleMessage('')
	}

	function handleProductLookup(event) {
		event.preventDefault()
		if (!normalizedProductQuery) {
			setProductMessage('Kirjoita tuotenimi tai tuotekoodi.')
			return
		}

		const exactCodeMatch = products.find((product) =>
			getProductCodes(product).includes(normalizedProductQuery),
		)
		const exactNameMatches = products.filter(
			(product) => product.name.trim().toLocaleLowerCase('fi-FI') === normalizedProductQuery,
		)
		const exactMatch = exactCodeMatch ?? (exactNameMatches.length === 1 ? exactNameMatches[0] : null)

		if (exactMatch) {
			addProductToSale(exactMatch)
		} else if (productMatches.length === 1) {
			addProductToSale(productMatches[0])
		} else if (productMatches.length > 1) {
			setProductMessage('Valitse oikea tuote hakutuloksista.')
		} else {
			setProductMessage('Tuotetta ei löytynyt. Tarkista nimi tai tuotekoodi.')
		}
	}

	function updateSaleQuantity(productId, change) {
		setRegisterCart((currentItems) => currentItems
			.map((item) => item.id === productId
				? { ...item, quantity: item.quantity + change }
				: item)
			.filter((item) => item.quantity > 0))
		setSaleMessage('')
	}

	function handleSaleSubmit() {
		const result = onCreateSale({
			items: registerCart.map((item) => ({ productId: item.id, quantity: item.quantity })),
			customerId: selectedCustomerId,
			paymentMethod,
		})

		if (!result.success) {
			setSaleMessage(result.message)
			return
		}

		setRegisterCart([])
		setSelectedCustomerId('')
		setSaleMessage(
			`Myynti ${result.orderId} kirjattu (${formatPrice(result.total)}).`
			+ (result.pointsEarned ? ` Asiakkaalle kertyi ${result.pointsEarned} pistettä.` : ''),
		)
	}

	function handleReturnSubmit(event) {
		event.preventDefault()
		if (!selectedReturnSale || !selectedReturnItem) {
			setReturnMessage('Valitse palautettava myynti ja tuote.')
			return
		}

		if (
			!Number.isInteger(returnQuantity)
			|| returnQuantity < 1
			|| returnQuantity > selectedReturnItem.remainingQuantity
		) {
			setReturnMessage('Palautusmäärä ylittää myynnistä jäljellä olevan määrän.')
			return
		}

		const order = selectedReturnSale.order
		const orderId = String(order.orderId ?? order.Id)
		const item = selectedReturnItem.item
		const returnedAt = new Date().toISOString()
		const returnRecord = {
			returnId: `RET-${Date.parse(returnedAt)}-${returns.length + 1}`,
			originalSaleId: orderId,
			returnedAt,
			customerName: selectedReturnSale.user.name,
			customerEmail: selectedReturnSale.user.email || null,
			items: [{
				originalItemIndex: selectedReturnItem.index,
				productId: item.productId,
				productName: productNames.get(item.productId) ?? item.productName ?? item.productId,
				quantity: returnQuantity,
				unitPrice: item.unitPrice,
			}],
			refundTotal,
			refundMethod,
			refundStatus: 'hyvitys-kirjattu',
		}
		const updatedReturns = [returnRecord, ...returns]

		try {
			window.localStorage.setItem(RETURNS_STORAGE_KEY, JSON.stringify(updatedReturns))
		} catch {
			setReturnMessage('Palautusta ei voitu tallentaa. Yritä uudelleen.')
			return
		}

		setReturns(updatedReturns)
		setSelectedReturnItemIndex('')
		setReturnQuantity(1)
		setReturnMessage(
			`Palautus ${returnRecord.returnId} kirjattu. Hyvitys ${formatPrice(refundTotal)} (${refundMethod}).`,
		)
	}

	function downloadReturns() {
		try {
			const file = new Blob([JSON.stringify(returns, null, 2)], {
				type: 'application/json',
			})
			const downloadUrl = URL.createObjectURL(file)
			const link = document.createElement('a')
			link.href = downloadUrl
			link.download = 'returns.json'
			document.body.appendChild(link)
			link.click()
			link.remove()
			window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
		} catch {
			setReturnMessage('Palautustiedoston lataus ei onnistunut.')
		}
	}

	return (
		<main className="cash-register-page">
			<header className="cash-register" aria-labelledby="cash-register-title">
				<h1 id="cash-register-title">Kassajärjestelmä</h1>
				<nav className="cash-register__actions" aria-label="Kassatoiminnot">
					{registerActions.map((action) => (
						<button
							className="cash-register__action"
							type="button"
							key={action}
							aria-pressed={selectedAction === action}
							onClick={() => setSelectedAction(action)}
						>
							{action}
						</button>
					))}
				</nav>
			</header>

			{selectedAction === 'Myynti' && (
				<section className="profile-section cash-register-results cash-register-pos" aria-labelledby="cash-pos-title">
					<div className="profile-section__heading">
						<h2 id="cash-pos-title">Uusi myynti</h2>
						<span>{registerCart.reduce((count, item) => count + item.quantity, 0)} tuotetta</span>
					</div>
					<div className="cash-register-pos__layout">
						<div className="cash-register-pos__lookup">
							<form className="cash-register__search" onSubmit={handleProductLookup}>
								<label htmlFor="cash-product-search">Skannaa tuotekoodi tai hae tuotetta</label>
								<div className="cash-register__lookup-row">
									<input
										id="cash-product-search"
										type="search"
										value={productQuery}
										onChange={(event) => {
											setProductQuery(event.target.value)
											setProductMessage('')
										}}
										placeholder="Tuotenimi tai tuotekoodi"
										autoComplete="off"
									/>
									<button className="cash-register__primary-button" type="submit">Hae / lisää</button>
								</div>
								<p className="cash-register__hint">
									Viivakoodinlukija toimii näppäimistönä: skannaa koodi ja paina Enter.
								</p>
								{productMessage && <p className="cash-register__message" role="status">{productMessage}</p>}
							</form>
							{productMatches.length > 0 && (
								<ul className="cash-register__product-results" aria-label="Tuotehakutulokset">
									{productMatches.map((product) => (
										<li key={product.id}>
											<div>
												<strong>{product.name}</strong>
												<span>Tuotekoodi {product.id} · {formatPrice(product.price)}</span>
											</div>
											<button
												className="cash-register__secondary-button"
												type="button"
												onClick={() => addProductToSale(product)}
											>
												Lisää
											</button>
										</li>
									))}
								</ul>
							)}
						</div>

						<section className="cash-register-pos__basket" aria-labelledby="cash-basket-title">
							<h3 id="cash-basket-title">Myyntikori</h3>
							{registerCart.length ? (
								<ul className="cash-register__basket-list">
									{registerCart.map((item) => (
										<li key={item.id}>
											<div className="cash-register__basket-product">
												<strong>{item.name}</strong>
												<span>{formatPrice(item.price)} / kpl</span>
											</div>
											<div className="cash-register__quantity">
												<button
													type="button"
													aria-label={`Vähennä tuotetta ${item.name}`}
													onClick={() => updateSaleQuantity(item.id, -1)}
												>−</button>
												<span>{item.quantity}</span>
												<button
													type="button"
													aria-label={`Lisää tuotetta ${item.name}`}
													onClick={() => updateSaleQuantity(item.id, 1)}
												>+</button>
											</div>
											<strong>{formatPrice(item.price * item.quantity)}</strong>
										</li>
									))}
								</ul>
							) : (
								<p className="cash-register__empty">Skannaa tai hae tuotteita aloittaaksesi.</p>
							)}

							<div className="cash-register-pos__checkout">
								<div className="login-field">
									<label htmlFor="cash-sale-customer">Asiakas (vapaaehtoinen)</label>
									<select
										id="cash-sale-customer"
										value={selectedCustomerId}
										onChange={(event) => setSelectedCustomerId(event.target.value)}
									>
										<option value="">Käteisasiakas</option>
										{users.map((user) => (
											<option value={user.id} key={user.id}>{user.name} · {user.email}</option>
										))}
									</select>
								</div>
								<div className="login-field">
									<label htmlFor="cash-sale-payment">Maksutapa</label>
									<select
										id="cash-sale-payment"
										value={paymentMethod}
										onChange={(event) => setPaymentMethod(event.target.value)}
									>
										<option value="kortti">Kortti</option>
										<option value="käteinen">Käteinen</option>
									</select>
								</div>
								<div className="cash-register-pos__total">
									<span>Yhteensä</span>
									<strong>{formatPrice(cartSubtotal)}</strong>
								</div>
								{selectedCustomer && (
									<p className="cash-register__hint">
										Kanta-asiakaspisteitä kaupan jälkeen: {getLoyaltyBalance(selectedCustomer.purchaseHistory ?? [])}
										{' '}+ {Math.floor(cartSubtotal / 10)}
									</p>
								)}
								<button
									className="cash-register__primary-button"
									type="button"
									disabled={!registerCart.length}
									onClick={handleSaleSubmit}
								>
									Kirjaa myynti
								</button>
								{saleMessage && <p className="cash-register__message" role="status">{saleMessage}</p>}
							</div>
						</section>
					</div>
				</section>
			)}

			{selectedAction === 'Myyntiraportit' && (
				<section className="profile-section cash-register-results" aria-labelledby="cash-sales-title">
					<div className="profile-section__heading">
						<h2 id="cash-sales-title">Myyntilista</h2>
						<span>{sales.length} myyntiä</span>
					</div>
					{sales.length ? (
						<div className="purchase-history">
							{sales.map(({ user, order }, index) => (
								<article
									className="purchase-order"
									key={`${user.email}-${order.orderId ?? order.Id}-${index}`}
								>
									<header className="purchase-order__header">
										<div>
											<h3>Myynti {order.orderId ?? order.Id ?? '—'}</h3>
											<p>
												{user.name} · {user.email || 'ei asiakastiliä'} · {formatDate(order.purchasedAt)}
												{order.paymentMethod && ` · ${order.paymentMethod}`}
											</p>
										</div>
										<strong>{formatPrice(order.total)}</strong>
									</header>
									<ul>
										{(order.items ?? []).map((item, itemIndex) => (
											<li key={`${item.productId}-${itemIndex}`}>
												<span>
													{productNames.get(item.productId) ?? item.productName ?? item.productId}
													{' '}× {item.quantity}
												</span>
												<span>{formatPrice(item.unitPrice * item.quantity)}</span>
											</li>
										))}
									</ul>
								</article>
							))}
						</div>
					) : (
						<p className="purchase-history__empty">Myyntejä ei ole vielä kirjattu.</p>
					)}
				</section>
			)}

			{selectedAction === 'Asiakastiedot' && (
				<section className="profile-section cash-register-results" aria-labelledby="cash-customers-title">
					<div className="profile-section__heading">
						<h2 id="cash-customers-title">Asiakastiedot</h2>
						<span>{filteredCustomers.length} / {users.length} asiakasta</span>
					</div>
					<div className="cash-register__search">
						<label htmlFor="cash-customer-search">Hae nimellä tai sähköpostilla</label>
						<input
							id="cash-customer-search"
							type="search"
							value={customerSearch}
							onChange={(event) => setCustomerSearch(event.target.value)}
						/>
					</div>
					<div className="cash-register__table-wrap">
						<table className="cash-register__table">
							<thead>
								<tr>
									<th scope="col">Asiakas</th>
									<th scope="col">Sähköposti</th>
									<th scope="col">Ostoja</th>
								</tr>
							</thead>
							<tbody>
								{filteredCustomers.map((user) => (
									<tr key={user.id}>
										<td>{user.name}</td>
										<td>{user.email}</td>
										<td>{user.purchaseHistory?.length ?? 0}</td>
									</tr>
								))}
							</tbody>
						</table>
						{filteredCustomers.length === 0 && (
							<p className="purchase-history__empty">Haulla ei löytynyt asiakkaita.</p>
						)}
					</div>
				</section>
			)}

			{selectedAction === 'Palautukset' && (
				<section className="profile-section cash-register-results cash-register-returns" aria-labelledby="cash-returns-title">
					<div className="profile-section__heading">
						<h2 id="cash-returns-title">Palautukset</h2>
						<div className="cash-register-returns__heading-actions">
							<span>{returns.length} palautusta</span>
							<button
								className="cash-register__secondary-button"
								type="button"
								onClick={downloadReturns}
							>
								Lataa returns.json
							</button>
						</div>
					</div>
					<p className="cash-register__loyalty-note">
						Palautukset tallentuvat tähän selaimeen. Valitse hyvitystapa ja suorita maksu asiakkaalle kassalla tai korttipäätteellä ennen vahvistamista.
					</p>

					<form className="cash-register-returns__form" onSubmit={handleReturnSubmit}>
						<div className="login-field">
							<label htmlFor="cash-return-sale">Alkuperäinen myynti</label>
							<select
								id="cash-return-sale"
								value={selectedReturnSaleId}
								onChange={(event) => {
									setSelectedReturnSaleId(event.target.value)
									setSelectedReturnItemIndex('')
									setReturnQuantity(1)
									setReturnMessage('')
								}}
								required
							>
								<option value="">Valitse myynti</option>
								{sales.map(({ user, order }) => {
									const orderId = String(order.orderId ?? order.Id ?? '')
									return (
										<option value={orderId} key={orderId}>
											{orderId} · {user.name} · {formatDate(order.purchasedAt)}
										</option>
									)
								})}
							</select>
						</div>

						<div className="login-field">
							<label htmlFor="cash-return-item">Palautettava tuote</label>
							<select
								id="cash-return-item"
								value={selectedReturnItemIndex}
								onChange={(event) => {
									setSelectedReturnItemIndex(event.target.value)
									setReturnQuantity(1)
									setReturnMessage('')
								}}
								disabled={!selectedReturnSale || returnableItems.length === 0}
								required
							>
								<option value="">
									{returnableItems.length ? 'Valitse tuote' : 'Ei palautettavia tuotteita'}
								</option>
								{returnableItems.map(({ item, index, remainingQuantity }) => (
									<option value={index} key={`${item.productId}-${index}`}>
										{productNames.get(item.productId) ?? item.productName ?? item.productId}
										{' '}· {remainingQuantity} kpl · {formatPrice(item.unitPrice)} / kpl
									</option>
								))}
							</select>
						</div>

						<div className="cash-register-returns__controls">
							<div className="login-field">
								<label htmlFor="cash-return-quantity">Palautettava määrä</label>
								<input
									id="cash-return-quantity"
									type="number"
									min="1"
									max={selectedReturnItem?.remainingQuantity ?? 1}
									step="1"
									value={returnQuantity}
									onChange={(event) => setReturnQuantity(Number(event.target.value))}
									disabled={!selectedReturnItem}
									required
								/>
							</div>
							<div className="login-field">
								<label htmlFor="cash-return-method">Hyvitystapa</label>
								<select
									id="cash-return-method"
									value={refundMethod}
									onChange={(event) => setRefundMethod(event.target.value)}
								>
									<option value="kortti">Kortti</option>
									<option value="käteinen">Käteinen</option>
								</select>
							</div>
							<div className="cash-register-pos__total">
								<span>Hyvitettävä summa</span>
								<strong>{formatPrice(refundTotal)}</strong>
							</div>
						</div>

						<button
							className="cash-register__primary-button"
							type="submit"
							disabled={!selectedReturnItem}
						>
							Vahvista palautus ja hyvitys
						</button>
						{returnMessage && <p className="cash-register__message" role="status">{returnMessage}</p>}
					</form>

					<div className="cash-register-returns__history">
						<h3>Palautushistoria</h3>
						{returns.length ? (
							<ul>
								{returns.map((record) => (
									<li key={record.returnId}>
										<div>
											<strong>{record.returnId} · myynti {record.originalSaleId}</strong>
											<span>
												{record.customerName} · {formatDate(record.returnedAt)} · {record.refundMethod}
											</span>
											<span>
												{record.items.map((item) => `${item.productName} × ${item.quantity}`).join(', ')}
											</span>
										</div>
										<strong>{formatPrice(record.refundTotal)}</strong>
									</li>
								))}
							</ul>
						) : (
							<p>Palautuksia ei ole vielä kirjattu.</p>
						)}
					</div>
				</section>
			)}

			{selectedAction === 'Asiakasedut' && (
				<section className="profile-section cash-register-results" aria-labelledby="cash-loyalty-title">
					<div className="profile-section__heading">
						<h2 id="cash-loyalty-title">Kanta-asiakasedut</h2>
						<span>{users.length} asiakasta</span>
					</div>
					<p className="cash-register__loyalty-note">
						Yksi piste jokaista tuotteisiin käytettyä kymmentä euroa kohden. Toimituskuluista ei kerry pisteitä.
					</p>
					<div className="cash-register__table-wrap">
						<table className="cash-register__table">
							<thead>
								<tr>
									<th scope="col">Asiakas</th>
									<th scope="col">Sähköposti</th>
									<th scope="col">Pisteet</th>
								</tr>
							</thead>
							<tbody>
								{customersByLoyalty.map((user) => (
									<tr key={user.id}>
										<td>{user.name}</td>
										<td>{user.email}</td>
										<td>{new Intl.NumberFormat('fi-FI').format(user.loyaltyPoints)}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</section>
			)}

			{selectedAction !== 'Myyntiraportit'
				&& selectedAction !== 'Asiakastiedot'
				&& selectedAction !== 'Myynti'
				&& selectedAction !== 'Asiakasedut' && (
					<p className="cash-register__notice" role="status">
						Tätä toimintoa ei ole vielä otettu käyttöön.
					</p>
				)}
		</main>
	)
}
