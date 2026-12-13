import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api'
import './ScenarioRunner.css'

const PROGRESS_STORAGE_KEY = 'pyramed.guided-scenario'
const EMPTY_PROGRESS = {
  scenarioId: null,
  patientId: null,
  currentBeat: 0,
  lastDescription: '',
}

const STEPS = [
  {
    title: 'Patient admitted',
    detail: 'Registration creates an admitted patient, assigns a bed, and records the event in the audit log.',
    subsystem: 'Registration · Audit',
  },
  {
    title: 'Normal vitals recorded',
    detail: 'A normal heart rate and oxygen reading are saved through the telemetry pipeline.',
    subsystem: 'Telemetry',
  },
  {
    title: 'Abnormal vital triggers an alert',
    detail: 'An out-of-range heart rate runs through clinical decision support and creates an alert.',
    subsystem: 'Telemetry · Decision support',
  },
  {
    title: 'Alert confirmed',
    detail: 'The patient list shows the active-alert status; operations shows the critical reading and assigned bed.',
    subsystem: 'Alerts · Operations',
  },
]

function readProgress() {
  const savedProgress = window.sessionStorage.getItem(PROGRESS_STORAGE_KEY)
  if (!savedProgress) return EMPTY_PROGRESS

  try {
    const progress = JSON.parse(savedProgress)
    if (
      typeof progress.scenarioId === 'string' &&
      Number.isInteger(progress.currentBeat) &&
      progress.currentBeat >= 0 &&
      progress.currentBeat <= STEPS.length &&
      (progress.patientId === null || typeof progress.patientId === 'string') &&
      typeof progress.lastDescription === 'string'
    ) {
      return progress
    }
  } catch {
    window.sessionStorage.removeItem(PROGRESS_STORAGE_KEY)
    return EMPTY_PROGRESS
  }

  window.sessionStorage.removeItem(PROGRESS_STORAGE_KEY)
  return EMPTY_PROGRESS
}

async function readResponse(response, fallbackMessage) {
  if (response.status === 404) {
    throw new Error('Scenario not found. Start a new scenario and try again.')
  }
  const body = await response.json()
  if (!response.ok) {
    throw new Error(body?.message || `${fallbackMessage} (${response.status}).`)
  }
  return body
}

export default function ScenarioRunner() {
  const [progress, setProgress] = useState(readProgress)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState('')
  const { scenarioId, patientId, currentBeat, lastDescription } = progress

  useEffect(() => {
    if (progress.scenarioId) {
      window.sessionStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress))
    } else {
      window.sessionStorage.removeItem(PROGRESS_STORAGE_KEY)
    }
  }, [progress])

  async function startScenario() {
    setIsBusy(true)
    setError('')
    try {
      const body = await readResponse(
        await apiFetch('/api/scenario/start', { method: 'POST' }),
        'Could not start the scenario',
      )
      if (!body.scenarioId) {
        throw new Error('The server did not return a scenario ID.')
      }
      setProgress({
        ...EMPTY_PROGRESS,
        scenarioId: body.scenarioId,
      })
    } catch (requestError) {
      setError(requestError.message || 'Could not start the scenario.')
    } finally {
      setIsBusy(false)
    }
  }

  async function advanceScenario() {
    setIsBusy(true)
    setError('')
    try {
      const body = await readResponse(
        await apiFetch('/api/scenario/advance', {
          method: 'POST',
          body: JSON.stringify({ scenarioId }),
        }),
        'Could not advance the scenario',
      )
      setProgress((current) => ({
        ...current,
        currentBeat: body.beat,
        lastDescription: body.description,
        patientId: body.patientId ?? current.patientId,
      }))
    } catch (requestError) {
      setError(requestError.message || 'Could not advance the scenario.')
    } finally {
      setIsBusy(false)
    }
  }

  async function resetScenario() {
    setIsBusy(true)
    setError('')
    try {
      await readResponse(
        await apiFetch('/api/scenario/reset', {
          method: 'POST',
          body: JSON.stringify({ scenarioId }),
        }),
        'Could not restart the scenario',
      )
      setProgress((current) => ({
        ...current,
        patientId: null,
        currentBeat: 0,
        lastDescription: '',
      }))
    } catch (requestError) {
      setError(requestError.message || 'Could not restart the scenario.')
    } finally {
      setIsBusy(false)
    }
  }

  const isComplete = currentBeat === STEPS.length

  return (
    <main className="scenario-runner" aria-labelledby="scenario-runner-title">
      <header className="scenario-runner__header">
        <p className="scenario-runner__eyebrow">Guided simulation</p>
        <h1 id="scenario-runner-title">Follow one patient event by event</h1>
        <p>
          Advance each beat to see the same patient move from admission through
          telemetry and an alert. Each beat is saved to the hospital system.
        </p>
      </header>

      <section className="scenario-runner__panel" aria-label="Scenario progress">
        <div className="scenario-runner__progress">
          <span>Progress</span>
          <span>{currentBeat} of {STEPS.length} events</span>
        </div>
        <progress aria-label="Scenario progress" max={STEPS.length} value={currentBeat} />

        <ol className="scenario-runner__steps">
          {STEPS.map((step, index) => {
            const beat = index + 1
            const isDone = currentBeat >= beat
            const isCurrent = currentBeat + 1 === beat && Boolean(scenarioId)
            return (
              <li
                className={[
                  'scenario-runner__step',
                  isDone ? 'scenario-runner__step--done' : '',
                  isCurrent ? 'scenario-runner__step--current' : '',
                ].filter(Boolean).join(' ')}
                key={step.title}
                aria-current={isCurrent ? 'step' : undefined}
              >
                <span className="scenario-runner__step-number">
                  {isDone ? '✓' : beat}
                </span>
                <div>
                  <h2>{step.title}</h2>
                  <p>{step.detail}</p>
                  <span className="scenario-runner__subsystem">{step.subsystem}</span>
                </div>
              </li>
            )
          })}
        </ol>

        {lastDescription && (
          <p className="scenario-runner__result" role="status">
            <strong>Latest event:</strong> {lastDescription}
          </p>
        )}

        {error && <p className="scenario-runner__error" role="alert">{error}</p>}

        <div className="scenario-runner__actions">
          {!scenarioId ? (
            <button disabled={isBusy} onClick={startScenario} type="button">
              {isBusy ? 'Starting…' : 'Start guided scenario'}
            </button>
          ) : isComplete ? (
            <button disabled={isBusy} onClick={resetScenario} type="button">
              {isBusy ? 'Restarting…' : 'Run it again'}
            </button>
          ) : (
            <button disabled={isBusy} onClick={advanceScenario} type="button">
              {isBusy ? 'Running event…' : `Run event ${currentBeat + 1}`}
            </button>
          )}

          {patientId && (
            <Link to={`/patients/${encodeURIComponent(patientId)}`}>
              Open this patient
            </Link>
          )}
          {currentBeat >= 3 && (
            <>
              <Link to="/patients">
                Open patient alert status
              </Link>
              <Link to="/clinical-analyst">
                Open operations view
              </Link>
            </>
          )}
          {isComplete && <span className="scenario-runner__complete">Scenario complete</span>}
        </div>
      </section>
    </main>
  )
}
