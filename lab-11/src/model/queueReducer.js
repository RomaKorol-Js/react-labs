/**
 * Ред'юсер черги замовлень.
 *
 * Стан: { orders: [...] }. Кожне замовлення — як у src/data/orders.js:
 *   { id, number, status, customer: { id, name }, items: [...] }
 * status — колонка на дошці: 'new' («Нові»), 'brewing' («Готуються»),
 * 'ready' («Готові») або 'served' («Видані»).
 *
 * Дії — події на сторінці:
 *   { type: 'order_placed', order: { id, customer: { id, name }, items } }
 *       бариста надіслав нове замовлення з форми. Номер і статус 'new'
 *       дає ред'юсер, кожен напій отримує done: false. id замовлення й
 *       гостя створює обробник події.
 *   { type: 'item_toggled', orderId, itemId }
 *       бариста відмітив напій готовим або зняв позначку
 *   { type: 'order_advanced', orderId }
 *       бариста натиснув «Почати», «Готово» чи «Видати»: замовлення
 *       переходить у наступну колонку
 *   { type: 'order_cancelled', orderId }
 *       бариста натиснув «Скасувати замовлення»
 *   { type: 'customer_renamed', customerId, name }
 *       бариста виправив ім'я гостя в «Деталях»
 *
 * Компоненти й тести читають стан лише через selectColumn і selectOrder
 * унизу файлу.
 */

const nextStatus = { new: 'brewing', brewing: 'ready', ready: 'served' }

// Номер останнього замовлення. У стані його не тримаємо: номери лише
// ростуть, а номер скасованого замовлення новому не дістається.
let lastNumber = 0

/** Початковий стан черги з вкладених замовлень, як їх повертає loadOrders(). */

function denormalizeOrder(state, order) {
  if (!order) return undefined

  const { customerId, ...orderData } = order
  return {
    ...orderData,
    customer: state.customers.byId[customerId],
  }
}

export function createInitialState(orders) {
  const ordersById = {}
  const orderIds = []
  const customersById = {}
  const customerIds = []

  for (const order of orders) {
    const { customer, ...orderData } = order

    if (!customersById[customer.id]) {
      customersById[customer.id] = { ...customer }
      customerIds.push(customer.id)
    }

    ordersById[order.id] = {
      ...orderData,
      customerId: customer.id,
    }
    orderIds.push(order.id)
  }

  return {
    orders: { byId: ordersById, ids: orderIds },
    customers: { byId: customersById, ids: customerIds },
    lastNumber: Math.max(0, ...orders.map((order) => order.number)),
  }
}

export function queueReducer(state, action) {
  switch (action.type) {
    case 'order_placed': {
      const { customer, ...orderData } = action.order
      const number = state.lastNumber + 1
      const order = {
        ...orderData,
        number,
        status: 'new',
        customerId: customer.id,
        items: action.order.items.map((item) => ({
          ...item,
          done: false,
        })),
      }

      const customerExists = Boolean(state.customers.byId[customer.id])

      return {
        ...state,
        lastNumber: number,
        orders: {
          ...state.orders,
          byId: {
            ...state.orders.byId,
            [order.id]: order,
          },
          ids: [...state.orders.ids, order.id],
        },
        customers: customerExists
          ? state.customers
          : {
              ...state.customers,
              byId: {
                ...state.customers.byId,
                [customer.id]: { ...customer },
              },
              ids: [...state.customers.ids, customer.id],
            },
      }
    }

    case 'item_toggled': {
      const order = state.orders.byId[action.orderId]
      if (!order) return state

      return {
        ...state,
        orders: {
          ...state.orders,
          byId: {
            ...state.orders.byId,
            [order.id]: {
              ...order,
              items: order.items.map((item) =>
                item.id === action.itemId
                  ? { ...item, done: !item.done }
                  : item,
              ),
            },
          },
        },
      }
    }

    case 'order_advanced': {
      const order = state.orders.byId[action.orderId]
      if (!order || !nextStatus[order.status]) return state

      return {
        ...state,
        orders: {
          ...state.orders,
          byId: {
            ...state.orders.byId,
            [order.id]: {
              ...order,
              status: nextStatus[order.status],
            },
          },
        },
      }
    }

    case 'order_cancelled': {
      const order = state.orders.byId[action.orderId]
      if (!order) return state

      const orderIds = state.orders.ids.filter((id) => id !== order.id)
      const ordersById = Object.fromEntries(
        Object.entries(state.orders.byId).filter(([id]) => id !== order.id),
      )

      // Залишаємо гостя, доки на нього посилається хоча б одне замовлення.
      const customerStillUsed = orderIds.some(
        (id) => ordersById[id].customerId === order.customerId,
      )

      if (customerStillUsed) {
        return {
          ...state,
          orders: { byId: ordersById, ids: orderIds },
        }
      }

      const customersById = Object.fromEntries(
        Object.entries(state.customers.byId).filter(
          ([id]) => id !== order.customerId,
        ),
      )
      const customerIds = state.customers.ids.filter(
        (id) => id !== order.customerId,
      )

      return {
        ...state,
        orders: { byId: ordersById, ids: orderIds },
        customers: { byId: customersById, ids: customerIds },
      }
    }

    case 'customer_renamed': {
      const customer = state.customers.byId[action.customerId]
      if (!customer) return state

      return {
        ...state,
        customers: {
          ...state.customers,
          byId: {
            ...state.customers.byId,
            [customer.id]: { ...customer, name: action.name },
          },
        },
      }
    }

    default:
      throw new Error(`Unknown action: ${action.type}`)
  }
}

/**
 * Замовлення однієї колонки (status) у порядку надходження, кожне разом із
 * гостем і напоями.
 */
export function selectColumn(state, status) {
  return state.orders.ids
    .map((id) => denormalizeOrder(state, state.orders.byId[id]))
    .filter((order) => order.status === status)
}

/** Замовлення за id разом із гостем і напоями; undefined, якщо його немає. */
export function selectOrder(state, id) {
  return denormalizeOrder(state, state.orders.byId[id])
}
