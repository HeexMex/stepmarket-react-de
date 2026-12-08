import { useEffect, useMemo, useState } from "react";
import rawMockData from "./data/mockData.json";

const data = rawMockData.variantA;
const STORAGE_KEY = "pr_de_state_variantA";
const placeholder = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='420'%3E%3Crect width='100%25' height='100%25' fill='%23e2e8f0'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dominant-baseline='middle' fill='%2364758b' font-family='Arial' font-size='28'%3EНет изображения%3C/text%3E%3C/svg%3E";
const money = (value) => new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 0 }).format(value);
const stock = (product) => product.variants.reduce((total, item) => total + item.quantity, 0);

function getInitialState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.products && saved?.orders) return saved;
  } catch { /* use initial mock data */ }
  return { products: data.products, orders: data.orders };
}

export default function App() {
  const [initial] = useState(getInitialState);
  const [products, setProducts] = useState(initial.products);
  const [orders, setOrders] = useState(initial.orders);
  const [user, setUser] = useState(null);
  const [screen, setScreen] = useState("catalog");
  const [previousScreen, setPreviousScreen] = useState("catalog");
  const [login, setLogin] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [draft, setDraft] = useState([]);
  const [clientId, setClientId] = useState("");
  const [notice, setNotice] = useState(null);

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify({ products, orders })); }, [products, orders]);
  useEffect(() => { document.title = `${data.companyName} — ${screen === "catalog" ? data.catalogTitle : "Оформление заказов"}`; }, [screen]);

  const isManager = user && ["manager", "admin"].includes(user.role_code);
  const clients = data.users.filter((item) => item.role_code === "client");
  const previousMonth = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
  const discount = user && !orders.some((order) => {
    const date = new Date(`${order.order_date}T00:00:00`);
    return order.user_id === user.id && date.getFullYear() === previousMonth.getFullYear() && date.getMonth() === previousMonth.getMonth();
  });
  const price = (product) => discount ? Math.round(product.base_price * 0.75) : product.base_price;
  const selectedProduct = products.find((item) => item.id === selectedId);
  const shownProducts = useMemo(() => products
    .filter((item) => category === "all" || String(item.category_id) === category)
    .filter((item) => `${item.name} ${item.manufacturer_name}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => sort === "asc" ? a.base_price - b.base_price : sort === "desc" ? b.base_price - a.base_price : 0), [products, category, search, sort]);
  const go = (next) => { setPreviousScreen(screen); setScreen(next); };
  const message = (type, text) => setNotice({ type, text });

  const logIn = (event) => {
    event.preventDefault();
    const found = data.users.find((item) => item.login === login.trim());
    if (!found) return message("error", "Пользователь с таким логином не найден.");
    setUser(found); setClientId(String(found.id)); setLogin(""); setScreen("catalog");
    message("info", `Добро пожаловать, ${found.full_name}.`);
  };
  const openProduct = (id) => { setSelectedId(id); setSelectedVariant(null); go("detail"); };
  const addToOrder = () => {
    if (!user) return go("login");
    const variant = selectedProduct?.variants.find((item) => item.id === selectedVariant);
    if (!variant) return message("warning", "Выберите размер товара.");
    if (!variant.quantity) return message("error", "Выбранного размера нет в наличии.");
    setDraft((items) => {
      const current = items.find((item) => item.variant_id === variant.id);
      if (current) {
        if (current.quantity >= variant.quantity) { message("warning", "Нельзя заказать больше товара, чем есть на складе."); return items; }
        return items.map((item) => item.variant_id === variant.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...items, { variant_id: variant.id, product_id: selectedProduct.id, product_name: selectedProduct.name, size: variant.size, quantity: 1, unit_price: price(selectedProduct) }];
    });
    message("info", "Товар добавлен в заказ.");
  };
  const placeOrder = () => {
    const owner = isManager ? clients.find((item) => item.id === Number(clientId)) : user;
    if (!owner || !draft.length) return message("warning", "Выберите клиента и добавьте хотя бы один товар.");
    const invalid = draft.some((item) => products.find((product) => product.id === item.product_id)?.variants.find((variant) => variant.id === item.variant_id)?.quantity < item.quantity);
    if (invalid) return message("error", "Остатки изменились: проверьте состав заказа.");
    const id = Math.max(0, ...orders.map((order) => order.id)) + 1;
    setProducts((current) => current.map((product) => ({ ...product, variants: product.variants.map((variant) => {
      const item = draft.find((draftItem) => draftItem.variant_id === variant.id);
      return item ? { ...variant, quantity: variant.quantity - item.quantity } : variant;
    }) })));
    setOrders((current) => [{ id, user_id: owner.id, client_full_name: owner.full_name, order_date: new Date().toISOString().slice(0, 10), items: draft.map((item, index) => ({ ...item, id: Date.now() + index })) }, ...current]);
    setDraft([]); setScreen("catalog"); message("info", `Заказ №${id} оформлен.`);
  };

  return <div>
    <header className="app-header">
      <button className="brand brand-button" onClick={() => setScreen("catalog")}><span className="logo-mark">SM</span><span><b>{data.companyName}</b><small>Система оформления заказов</small></span></button>
      <div className="header-actions">
        {isManager && <button className="btn" onClick={() => go("orders")}>Заказы</button>}
        {user ? <><div className="user-badge"><b>{user.full_name}</b><small>{user.role_name}</small></div><button className="btn" onClick={() => { setUser(null); setDraft([]); setScreen("catalog"); }}>Выйти</button></> : <button className="btn btn-primary" onClick={() => go("login")}>Войти</button>}
      </div>
    </header>
    <main className="container">
      {notice && <div className={`notice notice-${notice.type}`}><span>{notice.text}</span><button className="btn" onClick={() => setNotice(null)}>Закрыть</button></div>}
      {screen === "login" && <section className="panel login-box"><div className="page-bar"><h1>Авторизация</h1><button className="btn" onClick={() => setScreen(previousScreen)}>← Назад</button></div><form onSubmit={logIn}><label>Логин пользователя<input className="input" autoFocus value={login} onChange={(event) => setLogin(event.target.value)} placeholder="client1, manager1, admin1" /></label><p className="field-hint">Пароль не требуется. Доступны client1, client2, manager1, admin1.</p><button className="btn btn-primary full" type="submit">Войти</button></form></section>}
      {screen === "catalog" && <section>
        <div className="page-bar"><h1>{data.catalogTitle}</h1>{user && <span className="discount-badge">{discount ? "Скидка клиента 25%" : "Обычная цена"}</span>}</div>
        {user && <div className="filters-bar"><input className="input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск по названию или производителю" /><select className="select" value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">Все категории</option>{data.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select className="select" value={sort} onChange={(event) => setSort(event.target.value)}><option value="">Без сортировки</option><option value="asc">Цена: по возрастанию</option><option value="desc">Цена: по убыванию</option></select></div>}
        <div className="catalog-list">{shownProducts.map((product) => { const quantity = stock(product); return <article className={`product-card ${quantity <= 3 ? "low-stock" : ""}`} key={product.id} onClick={() => openProduct(product.id)}><img className="product-thumb" src={product.image || placeholder} alt={product.name} onError={(event) => { event.currentTarget.src = placeholder; }} /><div><h2 className="product-title">{product.name}</h2><div className="product-meta"><span>{product.category_name}</span><span>Производитель: {product.manufacturer_name}</span><span>На складе: {quantity > 3 ? "много" : "мало"} ({quantity} шт.)</span></div></div><div className="product-price-col">{discount && <span className="price-old">{money(product.base_price)}</span>}<b className="price-current">{money(price(product))}</b>{discount && <span className="discount-badge">−25%</span>}</div></article>; })}</div>
      </section>}
      {screen === "detail" && selectedProduct && <section className="panel"><div className="page-bar"><h1>Карточка товара</h1><button className="btn" onClick={() => setScreen(previousScreen)}>← Назад</button></div><div className="detail-grid"><img className="detail-image" src={selectedProduct.image || placeholder} alt={selectedProduct.name} onError={(event) => { event.currentTarget.src = placeholder; }} /><div><h2>{selectedProduct.name}</h2><p>{selectedProduct.description}</p><p><b>Производитель:</b> {selectedProduct.manufacturer_name}</p><p><b>Состав:</b> {selectedProduct.composition}</p><p>{discount && <span className="price-old">{money(selectedProduct.base_price)} </span>}<b className="price-current">{money(price(selectedProduct))}</b></p><b>Размер:</b><div className="size-buttons">{selectedProduct.variants.map((variant) => <button key={variant.id} className={`size-btn ${selectedVariant === variant.id ? "active" : ""}`} disabled={!variant.quantity} onClick={() => setSelectedVariant(variant.id)}>{variant.size} ({variant.quantity})</button>)}</div><button className="btn btn-primary" onClick={addToOrder}>{user ? "Добавить в заказ" : "Войти для заказа"}</button></div></div></section>}
      {screen === "orders" && isManager && <section><div className="page-bar"><h1>Управление заказами</h1><button className="btn" onClick={() => setScreen(previousScreen)}>← Назад</button></div><div className="panel"><h2>Новый заказ</h2><label>Клиент<select className="select" value={clientId} onChange={(event) => setClientId(event.target.value)}>{clients.map((client) => <option key={client.id} value={client.id}>{client.full_name}</option>)}</select></label>{draft.length ? <table className="table"><thead><tr><th>Товар</th><th>Размер</th><th>Кол-во</th><th>Сумма</th><th /></tr></thead><tbody>{draft.map((item) => <tr key={item.variant_id}><td>{item.product_name}</td><td>{item.size}</td><td>{item.quantity}</td><td>{money(item.quantity * item.unit_price)}</td><td><button className="btn btn-danger" onClick={() => setDraft((current) => current.filter((entry) => entry.variant_id !== item.variant_id))}>Удалить</button></td></tr>)}</tbody></table> : <p>Добавьте товары из карточки каталога.</p>}<p><b>Итого: {money(draft.reduce((sum, item) => sum + item.quantity * item.unit_price, 0))}</b></p><button className="btn btn-primary" disabled={!draft.length} onClick={placeOrder}>Оформить заказ</button></div><div className="panel"><h2>Все заказы</h2><table className="table"><thead><tr><th>№</th><th>Дата</th><th>Клиент</th><th>Позиции</th><th>Сумма</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td>{order.id}</td><td>{order.order_date}</td><td>{order.client_full_name}</td><td>{order.items.map((item) => `${item.product_name} ×${item.quantity}`).join(", ")}</td><td>{money(order.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0))}</td></tr>)}</tbody></table></div></section>}
    </main>
  </div>;
}
