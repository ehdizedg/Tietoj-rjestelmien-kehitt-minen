import { useState } from 'react'
import { Link } from 'react-router-dom'

const formatPrice = (price) => new Intl.NumberFormat('fi-FI', {
	style: 'currency',
	currency: 'EUR',
}).format(price)

export default function CartPage({ cartItems, currentUser, onQuantityChange, onRemove, onPurchase }) {
	const [purchaseFeedback, setPurchaseFeedback] = useState({ message: '', isError: false })
	const [checkoutOpen, setCheckoutOpen] = useState(false)
	const [shippingMethod, setShippingMethod] = useState('pickup')
	const [shippingAddress, setShippingAddress] = useState('')
	const subtotal = cartItems.reduce((total, item) => total + item.price * item.quantity, 0)
	const shippingCost = shippingMethod === 'home' ? 8.9 : 4.9

	function handlePurchase(event) {
		event.preventDefault()
		const result = onPurchase({ shippingMethod, shippingAddress, shippingCost })
		setPurchaseFeedback({
			message: result.success
				? `Tilaus ${result.orderId} tehtiin onnistuneesti. Pisteitä kertyi: ${result.pointsEarned}.`
				: result.message,
			isError: !result.success,
		})
	}

	if (cartItems.length === 0) {
		return (
			<main className="store-page">
				<section className="cart-empty" aria-labelledby="cart-title">
					<h1 id="cart-title">Ostoskori</h1>
					<p>Ostoskorisi on vielä tyhjä.</p>
					{purchaseFeedback.message && (
						<p
							className={`login-status ${purchaseFeedback.isError ? 'is-error' : 'is-success'}`}
							role="status"
							aria-live="polite"
						>
							{purchaseFeedback.message}
						</p>
					)}
					<Link className="cart-button" to="/mainPage">Tutustu tuotteisiin</Link>
				</section>
			</main>
		)
	}

	return (
		<main className="store-page">
			<div className="cart-page">
				<header className="cart-page__header">
					<h1>Ostoskori</h1>
					<p>{cartItems.reduce((count, item) => count + item.quantity, 0)} tuotetta</p>
				</header>

				<div className="cart-layout">
					<section className="cart-items" aria-label="Ostoskorin tuotteet">
						{cartItems.map((item) => (
							<article className="cart-item" key={item.id}>
								<div className="cart-item__details">
									<h2>{item.name}</h2>
									<p>{formatPrice(item.price)} / kpl</p>
								</div>
								<div className="cart-item__controls">
									<div className="quantity-control" aria-label={`${item.name}, määrä ${item.quantity}`}>
										<button
											type="button"
											aria-label={`Vähennä tuotteen ${item.name} määrää`}
											disabled={item.quantity <= 1}
											onClick={() => onQuantityChange(item.id, item.quantity - 1)}
										>
											−
										</button>
										<span aria-live="polite">{item.quantity}</span>
										<button
											type="button"
											aria-label={`Lisää tuotteen ${item.name} määrää`}
											onClick={() => onQuantityChange(item.id, item.quantity + 1)}
										>
											+
										</button>
									</div>
									<button
										className="cart-item__remove"
										type="button"
										onClick={() => onRemove(item.id)}
									>
										Poista
									</button>
								</div>
								<strong className="cart-item__total">
									{formatPrice(item.price * item.quantity)}
								</strong>
							</article>
						))}
						<Link className="cart-continue" to="/mainPage">Jatka ostoksia</Link>
					</section>

					<aside className="cart-summary" aria-labelledby="cart-summary-title">
						<h2 id="cart-summary-title">Yhteenveto</h2>
						<div className="cart-summary__row">
							<span>Välisumma</span>
							<strong>{formatPrice(subtotal)}</strong>
						</div>
						{checkoutOpen && (
							<div className="cart-summary__row">
								<span>Toimitus</span>
								<strong>{formatPrice(shippingCost)}</strong>
							</div>
						)}
						<p className="cart-summary__note">Testitilaus: maksua tai toimitusta ei käsitellä.</p>
						<div className="cart-summary__total">
							<span>Yhteensä</span>
							<strong>{formatPrice(subtotal + (checkoutOpen ? shippingCost : 0))}</strong>
						</div>
						{currentUser ? (
							checkoutOpen ? (
								<form className="cart-shipping" onSubmit={handlePurchase}>
									<h3>Valitse toimitustapa</h3>
									<label className="cart-shipping__option">
										<input
											type="radio"
											name="shipping-method"
											value="pickup"
											checked={shippingMethod === 'pickup'}
											onChange={() => setShippingMethod('pickup')}
										/>
										<span>Noudan itse</span>
										<strong>{formatPrice(4.9)}</strong>
									</label>
									<label className="cart-shipping__option">
										<input
											type="radio"
											name="shipping-method"
											value="home"
											checked={shippingMethod === 'home'}
											onChange={() => setShippingMethod('home')}
										/>
										<span>Kotiinkuljetus</span>
										<strong>{formatPrice(8.9)}</strong>
									</label>
									<label className="login-field">
										<span>{shippingMethod === 'pickup' ? 'Pakettiautomaatin osoite' : 'Toimitusosoite'}</span>
										<input
											type="text"
											required
											value={shippingAddress}
											onChange={(event) => setShippingAddress(event.target.value)}
											placeholder={shippingMethod === 'pickup' ? 'Esim. Keskuskatu 1, Helsinki' : 'Katuosoite, postinumero ja kaupunki'}
										/>
									</label>
									<button className="cart-button cart-checkout" type="submit">
										Vahvista tilaus
									</button>
									<button
										className="cart-shipping__back"
										type="button"
										onClick={() => setCheckoutOpen(false)}
									>
										Takaisin ostoskoriin
									</button>
								</form>
							) : (
								<button
									className="cart-button cart-checkout"
									type="button"
									onClick={() => setCheckoutOpen(true)}
								>
									Siirry kassalle
								</button>
							)
						) : (
							<Link className="cart-button cart-checkout" to="/login">
								Kirjaudu sisään tilataksesi
							</Link>
						)}
						{purchaseFeedback.message && (
							<p
								className={`login-status ${purchaseFeedback.isError ? 'is-error' : 'is-success'}`}
								role="status"
								aria-live="polite"
							>
								{purchaseFeedback.message}
							</p>
						)}
					</aside>
				</div>
			</div>
		</main>
	)
}
