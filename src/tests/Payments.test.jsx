import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import Payments from '../components/Payments/Payments'

// Mock supabase — bandas y pagos por usuario
vi.mock('../lib/supabaseClient', () => {
  const chain = () => {
    const state = {}
    state.select = vi.fn(() => state)
    state.eq = vi.fn(() => Promise.resolve({ data: [], error: null }))
    return state
  }
  return {
    supabase: {
      from: vi.fn(() => chain()),
    },
  }
})

vi.mock('react-hot-toast', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
  Toaster: () => null,
}))

vi.mock('../components/Spinner/Spinner', () => ({
  default: ({ message }) => <div data-testid="spinner">{message}</div>,
}))

vi.mock('../components/Payments/PaymentForm', () => ({
  default: ({ onSaved, onCancel, jobs, user }) => (
    <div data-testid="payment-form-mock">
      <button onClick={() => onSaved && onSaved()}>Save Payment</button>
      <button onClick={() => onCancel && onCancel()}>Cancel</button>
    </div>
  ),
}))

vi.mock('../components/Modal/Modal', () => ({
  default: ({ open, title, children, onCancel, onConfirm }) =>
    open ? (
      <div data-testid="modal-mock">
        <h3>{title}</h3>
        {children}
        <button onClick={onCancel}>Cancel Modal</button>
        <button onClick={onConfirm}>Confirm</button>
      </div>
    ) : null,
}))

vi.mock('../components/Payments/Payments.css', () => ({}))

describe('Payments', () => {
  it('renders payments component', async () => {
    render(<Payments user={{ id: 1 }} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /todas las bandas/i })).toBeInTheDocument()
    })
  })

  it('renders band filter dropdown', async () => {
    render(<Payments user={{ id: 1 }} />)

    await waitFor(() => {
      const trigger = screen.getByRole('button', { name: /todas las bandas/i })
      expect(trigger).toBeInTheDocument()
      expect(trigger).toHaveAttribute('aria-expanded', 'false')
    })
  })

  it('opens the band filter menu below the trigger, overlaying the list', async () => {
    render(<Payments user={{ id: 1 }} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /todas las bandas/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /todas las bandas/i }))

    const menu = screen.getByRole('listbox')
    expect(menu).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /todas las bandas/i }).parentNode.querySelector('.band-filter-menu')).toBe(menu)
  })

  it('closes the band filter menu when an option is selected', async () => {
    render(<Payments user={{ id: 1 }} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /todas las bandas/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /todas las bandas/i }))
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('option', { name: /todas las bandas/i }))
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('closes the band filter menu when clicking outside', async () => {
    render(<Payments user={{ id: 1 }} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /todas las bandas/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /todas las bandas/i }))
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    fireEvent.click(document.body)
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })
})