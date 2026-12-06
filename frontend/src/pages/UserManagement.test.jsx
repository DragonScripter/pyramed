// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import UserManagement from './UserManagement'

const { useAuth, getRoles, getStaffUsers, createStaffUser } = vi.hoisted(() => ({
  useAuth: vi.fn(),
  getRoles: vi.fn(),
  getStaffUsers: vi.fn(),
  createStaffUser: vi.fn(),
}))

vi.mock('../context/useAuth', () => ({ useAuth }))
vi.mock('../users/userApi', () => ({
  getRoles,
  getStaffUsers,
  createStaffUser,
  updateStaffUserActive: vi.fn(),
  updateStaffUserRole: vi.fn(),
}))

const roles = [
  { roleId: 'role-provider', name: 'Provider' },
  { roleId: 'role-admin', name: 'Administrator' },
]
const users = [
  { id: 'user-1', email: 'provider@pyramed.demo', displayName: 'Demo Provider', role: 'Provider', isActive: true },
]

beforeEach(() => {
  getRoles.mockResolvedValue(roles)
  getStaffUsers.mockResolvedValue(users)
  useAuth.mockReturnValue({ user: { role: 'Administrator' } })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('UserManagement', () => {
  it('shows editable user controls to an administrator', async () => {
    render(<UserManagement />)

    expect(await screen.findByText('Demo Provider')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Create user' })).toBeInTheDocument()
    expect(screen.getByLabelText('Demo Provider role')).toBeInTheDocument()
    expect(screen.getByLabelText('Demo Provider active')).toBeChecked()
  })

  it('validates required create-user fields before making an API request', async () => {
    render(<UserManagement />)
    await screen.findByText('Demo Provider')

    fireEvent.click(screen.getByRole('button', { name: 'Create user' }))

    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
    expect(screen.getByText('Display name is required.')).toBeInTheDocument()
    expect(createStaffUser).not.toHaveBeenCalled()
  })

  it('hides write controls for a user without users.write', async () => {
    useAuth.mockReturnValue({ user: { role: 'Provider' } })
    render(<UserManagement />)

    await screen.findByText('Demo Provider')
    await waitFor(() => expect(screen.getByText('Read-only access')).toBeInTheDocument())
    expect(screen.queryByRole('heading', { name: 'Create user' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Demo Provider role')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Demo Provider active')).not.toBeInTheDocument()
  })
})
