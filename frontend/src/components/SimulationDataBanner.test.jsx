// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SimulationDataBanner from './SimulationDataBanner'

describe('SimulationDataBanner', () => {
  it('identifies the application as simulation-only', () => {
    render(<SimulationDataBanner />)

    expect(screen.getByRole('note', { name: 'Simulation data notice' })).toHaveTextContent(
      'Simulated data only',
    )
  })
})
