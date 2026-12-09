/**
 * §4.5. Провайдер черги: компонент, який зберігає стан черги в useReducer
 * з withUndo(queueReducer), як зараз App, і передає його через
 * QueueContext і QueueDispatchContext компонентам, отриманим як children.
 *
 * Поки що кидає помилку. Вимоги — у тестах tests/QueueProvider.test.jsx.
 */

import { useState } from 'react'
import { createStore } from 'zustand'
import { loadOrders } from '../data/orders.js'
import { createInitialState, queueReducer } from './queueReducer.js'
import { createHistory, withUndo } from './withUndo.js'
import { QueueContext } from './queueContext.js'

const undoableQueue = withUndo(queueReducer)

export default function QueueProvider({ children }) {
  const [store] = useState(() =>
    createStore((set) => ({
      history: createHistory(createInitialState(loadOrders())),
      dispatch: (action) =>
        set((state) => ({
          history: undoableQueue(state.history, action),
        })),
    })),
  )

  return <QueueContext value={store}>{children}</QueueContext>
}
