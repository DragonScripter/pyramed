// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ScenarioRunner from './ScenarioRunner'

vi.mock('../api', () => ({ apiFetch: vi.fn() }))
import { apiFetch } from '../api'

const response = (body, ok = true) => ({
  ok,
  status: ok ? 200 : 500,
  json: async () => body,
})

describe('ScenarioRunner', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.sessionStorage.clear()
  })
  afterEach(() => {
    cleanup()
    window.sessionStorage.clear()
  })

  it('starts and advances all four persisted scenario beats', async () => {
    apiFetch
      .mockResolvedValueOnce(response({ scenarioId: 'scenario-1' }))
      .mockResolvedValueOnce(response({
        beat: 1,
        description: 'Demo patient admitted and assigned a bed.',
        patientId: 'patient-1',
      }))
      .mockResolvedValueOnce(response({
        beat: 2,
        description: 'Normal vitals recorded without an alert.',
        patientId: 'patient-1',
      }))
      .mockResolvedValueOnce(response({
        beat: 3,
        description: 'Abnormal heart rate recorded and alert generated.',
        patientId: 'patient-1',
      }))
      .mockResolvedValueOnce(response({
        beat: 4,
        description: 'Active demo alert confirmed. Scenario completed.',
        patientId: 'patient-1',
      }))

    render(
      <MemoryRouter>
        <ScenarioRunner />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Start guided scenario' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Run event 1' }))
    expect(await screen.findByText('Demo patient admitted and assigned a bed.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open this patient' })).toHaveAttribute(
      'href',
      '/patients/patient-1',
    )
    expect(screen.getByRole('link', { name: 'Open this patient' })).not.toHaveAttribute('target')

    fireEvent.click(screen.getByRole('button', { name: 'Run event 2' }))
    await screen.findByText('Normal vitals recorded without an alert.')
    fireEvent.click(screen.getByRole('button', { name: 'Run event 3' }))
    await screen.findByText('Abnormal heart rate recorded and alert generated.')
    expect(screen.getByRole('link', { name: 'Open patient alert status' })).toHaveAttribute(
      'href',
      '/patients',
    )
    expect(screen.getByRole('link', { name: 'Open patient alert status' })).not.toHaveAttribute('target')
    expect(screen.getByRole('link', { name: 'Open operations view' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Run event 4' }))
    expect(await screen.findByText('Active demo alert confirmed. Scenario completed.')).toBeInTheDocument()
    expect(screen.getByText('Scenario complete')).toBeInTheDocument()
    expect(apiFetch).toHaveBeenNthCalledWith(1, '/api/scenario/start', { method: 'POST' })
    expect(apiFetch).toHaveBeenNthCalledWith(2, '/api/scenario/advance', {
      method: 'POST',
      body: JSON.stringify({ scenarioId: 'scenario-1' }),
    })
  })

  it('restores scenario progress after returning from another route', async () => {
    apiFetch
      .mockResolvedValueOnce(response({ scenarioId: 'scenario-1' }))
      .mockResolvedValueOnce(response({
        beat: 1,
        description: 'Demo patient admitted and assigned a bed.',
        patientId: 'patient-1',
      }))
      .mockResolvedValueOnce(response({
        beat: 2,
        description: 'Normal vitals recorded without an alert.',
        patientId: 'patient-1',
      }))

    const firstRender = render(
      <MemoryRouter>
        <ScenarioRunner />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Start guided scenario' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Run event 1' }))
    await screen.findByText('Demo patient admitted and assigned a bed.')
    firstRender.unmount()

    render(
      <MemoryRouter>
        <ScenarioRunner />
      </MemoryRouter>,
    )

    expect(screen.getByText('1 of 4 events')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open this patient' })).toHaveAttribute(
      'href',
      '/patients/patient-1',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Run event 2' }))
    expect(await screen.findByText('Normal vitals recorded without an alert.')).toBeInTheDocument()
    expect(apiFetch).toHaveBeenNthCalledWith(3, '/api/scenario/advance', {
      method: 'POST',
      body: JSON.stringify({ scenarioId: 'scenario-1' }),
    })
  })

  it('shows server errors without advancing progress', async () => {
    apiFetch
      .mockResolvedValueOnce(response({ scenarioId: 'scenario-1' }))
      .mockResolvedValueOnce(response({ message: 'Scenario not found.' }, false))

    render(
      <MemoryRouter>
        <ScenarioRunner />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Start guided scenario' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Run event 1' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Scenario not found.')
    expect(screen.getByText('0 of 4 events')).toBeInTheDocument()
  })
})
