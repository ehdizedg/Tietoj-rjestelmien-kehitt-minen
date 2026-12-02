import { useState } from 'react'
import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom'
import './App.css'
import MainPage from './components/mainPage.jsx'
import CartPage from './pages/cart.jsx'
import LoginPage from './pages/login.jsx'
import LoginSuccessPage from './pages/loginSuccess.jsx'
import ProfilePage from './pages/profile.jsx'
import AdminPage from './pages/Admin.jsx'
import CashRegisterPage from './pages/cash_register.jsx'
import { initialProducts, initialUsers } from './data.js'
import { calculatePointsForPurchase } from './loyalty.js'

const SESSION_USER_KEY = 'kirja-kauppa-user'
const ADMIN_IDS_KEY = 'kirja-kauppa-admin-ids'
const CUSTOMER_ORDERS_KEY = 'kirja-kauppa-customer-orders'
const CASH_REGISTER_SALES_KEY = 'kirja-kauppa-cash-register-sales'

function getSavedAdminIds() {
  try {
    const savedIds = JSON.parse(window.localStorage.getItem(ADMIN_IDS_KEY) ?? '[]')
    return Array.isArray(savedIds) ? savedIds : []
  } catch {
    return []
  }
}

function getSavedCustomerOrders() {
  try {
    const savedOrders = JSON.parse(window.localStorage.getItem(CUSTOMER_ORDERS_KEY) ?? '[]')
    return Array.isArray(savedOrders) ? savedOrders : []
  } catch {
    return []
  }
}

function getSavedRegisterSales() {
  try {
    const savedSales = JSON.parse(window.localStorage.getItem(CASH_REGISTER_SALES_KEY) ?? '[]')
    return Array.isArray(savedSales) ? savedSales : []
  } catch {
    return []
  }
}

function getInitialUsers() {
  const savedAdminIds = new Set(getSavedAdminIds())
  const savedCustomerOrders = getSavedCustomerOrders()
  const savedRegisterSales = getSavedRegisterSales()
  return initialUsers.map((user) => ({
    ...user,
    isAdmin: user.isAdmin === true || savedAdminIds.has(user.id),
    purchaseHistory: [
      ...(user.purchaseHistory ?? []),
      ...savedCustomerOrders
        .filter((savedOrder) => savedOrder?.customerEmail === user.email && savedOrder.order)
        .map(({ order }) => order),
      ...savedRegisterSales
        .filter((sale) => sale?.customerEmail === user.email && sale.order)
        .map(({ order }) => order),
    ],
  }))
}

function getSavedUser() {
  try {
    const savedUser = window.sessionStorage.getItem(SESSION_USER_KEY)
    if (!savedUser) return null

    const parsedUser = JSON.parse(savedUser)
    const user = getInitialUsers().find((candidate) => candidate.id === parsedUser.id)
    return user ? {
      id: user.id,
      name: user.name,
      email: user.email,
      purchaseHistory: user.purchaseHistory ?? [],
      isAdmin: user.isAdmin,
    } : null
  } catch {
    return null
  }
}

function App() {
  const [cartItems, setCartItems] = useState([])
  const [products, setProducts] = useState(initialProducts)
  const [users, setUsers] = useState(getInitialUsers)
  const [registerSales, setRegisterSales] = useState(getSavedRegisterSales)
  const [currentUser, setCurrentUser] = useState(getSavedUser)
  const cartCount = cartItems.reduce((count, item) => count + item.quantity, 0)

  function addProduct(product) {
    setProducts((currentProducts) => [
      ...currentProducts,
      { ...product, id: `product-${Date.now()}` },
    ])
  }

  function addToCart(product) {
    setCartItems((currentItems) => {
      const existingItem = currentItems.find((item) => item.id === product.id)

      if (existingItem) {
        return currentItems.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item,
        )
      }

      return [...currentItems, { ...product, quantity: 1 }]
    })
  }

  function updateQuantity(productId, quantity) {
    setCartItems((currentItems) =>
      currentItems
        .map((item) => item.id === productId ? { ...item, quantity } : item)
        .filter((item) => item.quantity > 0),
    )
  }

  function removeFromCart(productId) {
    setCartItems((currentItems) => currentItems.filter((item) => item.id !== productId))
  }

  function purchaseCart(shipping) {
    if (!currentUser || cartItems.length === 0) {
      return { success: false, message: 'Kirjaudu sisään ja lisää tuotteita ostoskoriin.' }
    }

    const subtotal = cartItems.reduce((total, item) => total + item.price * item.quantity, 0)
    const pointsEarned = calculatePointsForPurchase(subtotal)
    const order = {
      orderId: `ORD-${Date.now()}`,
      purchasedAt: new Date().toISOString(),
      items: cartItems.map((item) => ({
        productId: item.id,
        productName: item.name,
        quantity: item.quantity,
        unitPrice: item.price,
      })),
      shippingMethod: shipping.shippingMethod,
      shippingAddress: shipping.shippingAddress,
      shippingCost: shipping.shippingCost,
      pointsEarned,
      total: subtotal + shipping.shippingCost,
    }
    const savedOrders = [
      { customerEmail: currentUser.email, order },
      ...getSavedCustomerOrders(),
    ]

    try {
      window.localStorage.setItem(CUSTOMER_ORDERS_KEY, JSON.stringify(savedOrders))
    } catch {
      return { success: false, message: 'Tilausta ei voitu tallentaa. Yritä uudelleen.' }
    }

    const purchaseHistory = [order, ...(currentUser.purchaseHistory ?? [])]
    setUsers((currentUsers) => currentUsers.map((user) => (
      user.email === currentUser.email ? { ...user, purchaseHistory } : user
    )))
    setCurrentUser({ ...currentUser, purchaseHistory })
    setCartItems([])

    return { success: true, orderId: order.orderId, pointsEarned }
  }

  function createRegisterSale({ items, customerId, paymentMethod }) {
    if (!Array.isArray(items) || items.length === 0) {
      return { success: false, message: 'Lisää myyntiin vähintään yksi tuote.' }
    }

    if (!['käteinen', 'kortti'].includes(paymentMethod)) {
      return { success: false, message: 'Valitse maksutapa.' }
    }

    const saleItems = items.map((item) => {
      const product = products.find((candidate) => candidate.id === item.productId)
      const quantity = Number(item.quantity)

      if (!product || !Number.isInteger(quantity) || quantity < 1) {
        return null
      }

      return {
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice: product.price,
      }
    })

    if (saleItems.some((item) => item === null)) {
      return { success: false, message: 'Myynnissä on virheellinen tuote tai määrä.' }
    }

    const customer = customerId
      ? users.find((user) => String(user.id) === String(customerId))
      : null
    if (customerId && !customer) {
      return { success: false, message: 'Valittua asiakasta ei löytynyt.' }
    }

    const subtotal = Math.round(
      saleItems.reduce((total, item) => total + item.unitPrice * item.quantity, 0) * 100,
    ) / 100
    const pointsEarned = customer ? calculatePointsForPurchase(subtotal) : 0
    const order = {
      orderId: `SALE-${Date.now()}`,
      purchasedAt: new Date().toISOString(),
      items: saleItems,
      paymentMethod,
      pointsEarned,
      total: subtotal,
    }
    const sale = {
      customerEmail: customer?.email ?? null,
      customerName: customer?.name ?? 'Käteisasiakas',
      order,
    }
    const updatedSales = [sale, ...registerSales]
    const updatedUsers = customer
      ? users.map((user) => (
          user.id === customer.id
            ? { ...user, purchaseHistory: [order, ...(user.purchaseHistory ?? [])] }
            : user
        ))
      : users

    try {
      window.localStorage.setItem(CASH_REGISTER_SALES_KEY, JSON.stringify(updatedSales))
    } catch {
      return { success: false, message: 'Myyntiä ei voitu tallentaa. Yritä uudelleen.' }
    }

    setRegisterSales(updatedSales)
    if (customer) {
      setUsers(updatedUsers)
      if (currentUser?.id === customer.id) {
        setCurrentUser({ ...currentUser, purchaseHistory: updatedUsers.find(
          (user) => user.id === customer.id,
        ).purchaseHistory })
      }
    }

    return { success: true, orderId: order.orderId, pointsEarned, total: subtotal }
  }

  function handleLogin(user) {
    const sessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      purchaseHistory: user.purchaseHistory ?? [],
      isAdmin: user.isAdmin === true,
    }

    setCurrentUser(sessionUser)
    try {
      window.sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(sessionUser))
    } catch {
      // The in-memory session remains available if browser storage is disabled.
    }
  }

  function handleLogout() {
    setCurrentUser(null)
    try {
      window.sessionStorage.removeItem(SESSION_USER_KEY)
    } catch {
      // The in-memory session is still cleared.
    }
  }

  function grantAdmin(userId) {
    const updatedUsers = users.map((user) => (
      user.id === userId ? { ...user, isAdmin: true } : user
    ))
    setUsers(updatedUsers)

    try {
      window.localStorage.setItem(
        ADMIN_IDS_KEY,
        JSON.stringify(updatedUsers.filter((user) => user.isAdmin).map((user) => user.id)),
      )
    } catch {
      // The role change remains active for the current app session.
    }

    if (currentUser?.id === userId) {
      const updatedCurrentUser = { ...currentUser, isAdmin: true }
      setCurrentUser(updatedCurrentUser)
      try {
        window.sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(updatedCurrentUser))
      } catch {
        // The in-memory role remains active for the current app session.
      }
    }
  }

  return (
    <BrowserRouter>
      <header className="site-header">
        <NavLink className="site-header__brand" to="/mainPage">Kirja Kauppa</NavLink>
        <nav className="site-nav" aria-label="Päänavigaatio">
          <NavLink to="/mainPage">Tuotteet</NavLink>
          <NavLink to="/cart" className="site-nav__cart">
            Ostoskori <span className="cart-count">{cartCount}</span>
          </NavLink>
          {currentUser?.isAdmin && (
            <>
              <NavLink to="/cash-register">Kassa</NavLink>
              <NavLink to="/admin">Hallinta</NavLink>
            </>
          )}
          {currentUser ? (
            <>
              <NavLink to="/profile">Oma tili</NavLink>
              <button className="site-nav__logout" type="button" onClick={handleLogout}>
                Kirjaudu ulos
              </button>
            </>
          ) : (
            <NavLink to="/login">Kirjaudu</NavLink>
          )}
        </nav>
      </header>
      <Routes>
        <Route
          path="/"
          element={(
            <MainPage
              products={products}
              users={users}
              userId={currentUser?.id ?? users[0]?.id}
              onAddToCart={addToCart}
            />
          )}
        />
        <Route
          path="/mainPage"
          element={(
            <MainPage
              products={products}
              users={users}
              userId={currentUser?.id ?? users[0]?.id}
              onAddToCart={addToCart}
            />
          )}
        />
        <Route
          path="/admin"
          element={currentUser?.isAdmin ? (
            <AdminPage
              products={products}
              users={users.map(({ id, name, email, isAdmin, purchaseHistory }) => ({
                id,
                name,
                email,
                isAdmin,
                purchaseHistory: purchaseHistory ?? [],
              }))}
              onAddProduct={addProduct}
              onGrantAdmin={grantAdmin}
            />
          ) : (
            <Navigate to={currentUser ? '/mainPage' : '/login'} replace />
          )}
        />
        <Route
          path="/cash-register"
          element={currentUser?.isAdmin
            ? <CashRegisterPage
                users={users.map(({ id, name, email, purchaseHistory }) => ({
                  id,
                  name,
                  email,
                  purchaseHistory: purchaseHistory ?? [],
                }))}
                products={products}
                registerSales={registerSales}
                onCreateSale={createRegisterSale}
              />
            : <Navigate to={currentUser ? '/mainPage' : '/login'} replace />}
        />
        <Route
          path="/cart"
          element={
            <CartPage
              cartItems={cartItems}
              currentUser={currentUser}
              onQuantityChange={updateQuantity}
              onRemove={removeFromCart}
              onPurchase={purchaseCart}
            />
          }
        />
        <Route path="/login" element={<LoginPage users={users} onLogin={handleLogin} />} />
        <Route path="/loginSuccess" element={<LoginSuccessPage />} />
        <Route
          path="/profile"
          element={currentUser
            ? <ProfilePage user={currentUser} />
            : <Navigate to="/login" replace />}
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}

function NotFoundPage() {
  return (
    <main className="route-page">
      <h1>Page not found</h1>
      <NavLink to="/mainPage">Go home</NavLink>
    </main>
  )
}


export default App
