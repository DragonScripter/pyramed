import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/useAuth'
import { PERMISSIONS } from '../config/roles'
import { hasPermission } from '../utils/auth'
import {
  createStaffUser,
  getRoles,
  getStaffUsers,
  updateStaffUserActive,
  updateStaffUserRole,
} from '../users/userApi'
import './UserManagement.css'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const emptyForm = { email: '', displayName: '', password: '', roleId: '' }

function validate(form, roles) {
  const errors = {}
  if (!EMAIL_PATTERN.test(form.email.trim())) errors.email = 'Enter a valid email address.'
  if (!form.displayName.trim()) errors.displayName = 'Display name is required.'
  if (form.password.length < 8) errors.password = 'Password must be at least 8 characters.'
  if (!roles.some((role) => role.roleId === form.roleId)) errors.roleId = 'Select a valid role.'
  return errors
}

export default function UserManagement() {
  const { user } = useAuth()
  const canManage = hasPermission(user?.role, PERMISSIONS.USERS_WRITE)
  const [users, setUsers] = useState([])
  const [roles, setRoles] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [message, setMessage] = useState({ type: '', text: '' })
  const [savingUserId, setSavingUserId] = useState(null)

  const rolesByName = useMemo(
    () => new Map(roles.map((role) => [role.name.toLowerCase(), role])),
    [roles],
  )

  const load = useCallback(async () => {
    setIsLoading(true)
    try {
      const [nextUsers, nextRoles] = await Promise.all([getStaffUsers(), getRoles()])
      setUsers(nextUsers)
      setRoles(nextRoles)
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Unable to load user accounts.' })
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    Promise.resolve().then(load)
  }, [load])

  function updateUser(id, changes) {
    setUsers((current) => current.map((entry) => entry.id === id ? { ...entry, ...changes } : entry))
  }

  async function handleRoleChange(entry, roleId) {
    const role = roles.find((item) => item.roleId === roleId)
    if (!role || role.name === entry.role) return
    setSavingUserId(entry.id)
    setMessage({ type: '', text: '' })
    try {
      const updated = await updateStaffUserRole(entry.id, roleId)
      updateUser(entry.id, { role: updated.role })
      setMessage({ type: 'success', text: `${entry.displayName}'s role was updated.` })
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Unable to update the user role.' })
    } finally {
      setSavingUserId(null)
    }
  }

  async function handleActiveChange(entry) {
    setSavingUserId(entry.id)
    setMessage({ type: '', text: '' })
    try {
      const updated = await updateStaffUserActive(entry.id, !entry.isActive)
      updateUser(entry.id, { isActive: updated.isActive })
      setMessage({ type: 'success', text: `${entry.displayName}'s account status was updated.` })
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Unable to update the account status.' })
    } finally {
      setSavingUserId(null)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = validate(form, roles)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setIsSubmitting(true)
    setMessage({ type: '', text: '' })
    try {
      const created = await createStaffUser({
        email: form.email.trim(),
        displayName: form.displayName.trim(),
        password: form.password,
        roleId: form.roleId,
      })
      setUsers((current) => [...current, created])
      setForm(emptyForm)
      setMessage({ type: 'success', text: `${created.displayName} was created.` })
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Unable to create the user account.' })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="user-management" aria-labelledby="user-management-title">
      <header className="user-management__header">
        <div><p>User access administration</p><h1 id="user-management-title">User Management</h1></div>
        <span>{canManage ? 'Account changes enabled' : 'Read-only access'}</span>
      </header>

      {message.text && <div className={`user-management__message user-management__message--${message.type}`} role="alert">{message.text}</div>}

      {canManage && (
        <section className="user-management__create" aria-labelledby="create-user-title">
          <h2 id="create-user-title">Create user</h2>
          <form onSubmit={handleSubmit} noValidate>
            <label>Email<input value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} aria-invalid={Boolean(errors.email)} /></label>
            <label>Display name<input value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} aria-invalid={Boolean(errors.displayName)} /></label>
            <label>Password<input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} aria-invalid={Boolean(errors.password)} /></label>
            <label>Role<select value={form.roleId} onChange={(event) => setForm({ ...form, roleId: event.target.value })} aria-invalid={Boolean(errors.roleId)}><option value="">Select role</option>{roles.map((role) => <option key={role.roleId} value={role.roleId}>{role.name}</option>)}</select></label>
            <div className="user-management__form-errors">{Object.values(errors).map((error) => <p key={error}>{error}</p>)}</div>
            <button disabled={isSubmitting} type="submit">{isSubmitting ? 'Creating...' : 'Create user'}</button>
          </form>
        </section>
      )}

      <section className="user-management__list" aria-labelledby="staff-users-title">
        <h2 id="staff-users-title">Staff accounts</h2>
        {isLoading ? <p role="status">Loading staff accounts...</p> : (
          <div className="user-management__table-wrap">
            <table><thead><tr><th>Email</th><th>Display name</th><th>Role</th><th>Status</th></tr></thead>
              <tbody>{users.map((entry) => {
                const selectedRole = rolesByName.get(entry.role?.toLowerCase())
                const isSaving = savingUserId === entry.id
                return <tr key={entry.id}><td>{entry.email}</td><td>{entry.displayName}</td><td>{canManage ? <select aria-label={`${entry.displayName} role`} disabled={isSaving} value={selectedRole?.roleId ?? ''} onChange={(event) => handleRoleChange(entry, event.target.value)}>{roles.map((role) => <option key={role.roleId} value={role.roleId}>{role.name}</option>)}</select> : entry.role}</td><td>{canManage ? <label className="user-management__toggle"><input aria-label={`${entry.displayName} active`} checked={Boolean(entry.isActive)} disabled={isSaving} onChange={() => handleActiveChange(entry)} type="checkbox" /><span>{entry.isActive ? 'Active' : 'Inactive'}</span></label> : <span>{entry.isActive ? 'Active' : 'Inactive'}</span>}</td></tr>
              })}</tbody>
            </table>
            {!users.length && <p>No staff accounts were found.</p>}
          </div>
        )}
      </section>
    </main>
  )
}
