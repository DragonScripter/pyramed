import { useCallback, useState } from 'react'
import { Routes, Route, useParams } from 'react-router-dom'
//import CriticalAlarmBanner from './components/CriticalAlarmBanner'
import HamburgerMenu from './components/HambugerMenu.jsx'
import ClinicalAnalystTerminal from './components/ClinicalAnalystTerminal'
import LiveTelemetryCard from './components/LiveTelemetryCard'
import PatientDemographicsCard from './components/PatientDemographicsCard'
import Registration from './components/Registration'
import PatientList from './components/PatientList'
import ReasonTracker from './components/ReasonTracker'
import BodyCompositionDashboard from './pages/BodyCompositionDashboard'
import LoginPage from './pages/LoginPage'
import ToastContainer from './components/ToastContainer'
import { ToastProvider } from './context/ToastProvider'
import usePatientVitals from './hooks/usePatientVitals'
import useAlertEventBridge from './hooks/useAlertEventBridge'
import ActivityLog, { ActivityLogProvider } from './components/ActivityLog.jsx'
import UserProfile from './components/UserProfile'
import WelcomePage from './components/WelcomePage'
import CdsInsightsSidebar from './components/CdsInsightsSidebar'
import useCdsEvaluation from './hooks/useCdsEvaluation'
import './App.css'
import RoleManagement from './pages/RoleManagement'
import ProtectedRoute from './components/ProtectedRoute'
import NotAuthorized from './pages/NotAuthorized'
import UserManagement from './pages/UserManagement'
import AccessLedger from './pages/AccessLedger'
import SimulationDataBanner from './components/SimulationDataBanner'
import ScenarioRunner from './components/ScenarioRunner'
import { PERMISSIONS, ROLES } from './config/roles'
const demoVitals = [
  { heartRate: 72, spO2: 98 },
  { heartRate: 72, spO2: 89 },
  { heartRate: 121, spO2: 97 },
  { heartRate: 75, oxygenSaturation: 97 },
  { heartRate: 75, spO2: 97 },
  { heartRate: 71, spO2: 99 },
]

const subscribeToDemoVitals = (onUpdate) => {
  let readingIndex = 0

  const intervalId = window.setInterval(() => {
    onUpdate(demoVitals[readingIndex])
    readingIndex = (readingIndex + 1) % demoVitals.length
  }, 2500)

  return () => window.clearInterval(intervalId)
}

function BedsideChart({
  defaultPatientId,
  demoTelemetry = false,
  publicDemo = false,
}) {
  const [alarmState, setAlarmState] = useState({
    isAlarmActive: false,
    violations: [],
  })
  const handleAlertEvent = useAlertEventBridge({
    // TODO: Connect to the global toast provider (Ticket 21, Subtask 1).
    // TODO: Connect to the activity log (Ticket 21, Subtask 2).
  })

  const handleAlarmChange = useCallback(
    (nextAlarmState) => {
      setAlarmState(nextAlarmState)
      handleAlertEvent(nextAlarmState)
    },
    [handleAlertEvent]
  )

  // Read the patient ID from the URL
  const { id } = useParams()

  // Use the URL ID, or fall back to the default patient ID
  const patientId = publicDemo ? null : (id ?? defaultPatientId)
  const {
    payload: latestPatientVital,
    status: telemetryStatus,
  } = usePatientVitals(demoTelemetry ? null : patientId)
  const { evaluation } = useCdsEvaluation(demoTelemetry ? null : patientId)
  const telemetryLabel = demoTelemetry
    ? 'Demo telemetry active'
    : telemetryStatus === 'connected'
      ? 'Live telemetry connected'
      : telemetryStatus === 'error'
        ? 'Live telemetry unavailable'
        : telemetryStatus === 'disconnected'
          ? 'Live telemetry disconnected'
          : patientId
            ? 'Connecting live telemetry...'
            : 'No patient selected'
  return (
    <main className="bedside-chart">
      <header className="bedside-chart__header">
        <div>
          <p className="bedside-chart__eyebrow">Clinical monitoring</p>
          <h1>Bedside Chart</h1>
        </div>

        <span className="bedside-chart__status">
          {telemetryLabel}
        </span>
      </header>

      {!publicDemo && (
        <section
          className="bedside-chart__patient"
          aria-label="Patient demographics"
        >
          <PatientDemographicsCard
            patientId={patientId}
          />
        </section>
      )}

      <section
        className="bedside-chart__telemetry"
        aria-label="Live bedside telemetry"
      >
        <LiveTelemetryCard
          key={demoTelemetry ? 'demo' : `live-${patientId}`}
          subscribeToVitals={demoTelemetry ? subscribeToDemoVitals : undefined}
          vitalUpdate={demoTelemetry ? undefined : latestPatientVital}
          onAlarmChange={handleAlarmChange}
        />
        <div className="bedside-chart__reason-tracker">
          <ReasonTracker
            active={alarmState.isAlarmActive}
            violations={alarmState.violations}
          />
        </div>
      </section>
       <section
        className="bedside-chart__cds"
        aria-label="Clinical decision support"
      >
        <CdsInsightsSidebar evaluation={evaluation} />
      </section>
    </main>
  )
}

function App() {
  // Default patient ID from query string or environment variable
  const [patientId] = useState(
    () =>
      new URLSearchParams(window.location.search).get('patientId') ??
      import.meta.env.VITE_PATIENT_ID ??
      ''
  )

  return (
    <ActivityLogProvider>
      <ToastProvider>
        <SimulationDataBanner />
        <HamburgerMenu patientId={patientId} />
        <Routes>
          <Route path="/" element={<WelcomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/not-authorized" element={<NotAuthorized />} />
          <Route
            path="/demo"
            element={<BedsideChart demoTelemetry={true} publicDemo={true} />}
          />

          <Route element={<ProtectedRoute />}>
            <Route path="/bedside" element={<BedsideChart defaultPatientId={patientId} />} />
            <Route path="/profile" element={<UserProfile />} />
            <Route path="/patients" element={<PatientList />} />
            <Route path="/patients/:id" element={<BedsideChart defaultPatientId={patientId} />} />
            <Route path="/scenario" element={<ScenarioRunner />} />
            <Route path="/demo-telemetry" element={<BedsideChart defaultPatientId={patientId} demoTelemetry={true} />} />
            <Route path="/body-composition" element={<BodyCompositionDashboard />} />
            <Route path="/clinical-analyst" element={<ClinicalAnalystTerminal />} />
          </Route>

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.PATIENTS_WRITE} />}>
            <Route path="/registration" element={<Registration />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={[ROLES.ADMINISTRATOR]} requiredPermission={PERMISSIONS.ROLES_WRITE} />}>
            <Route path="/admin/roles" element={<RoleManagement />} />
            <Route path="/access-ledger" element={<AccessLedger />} />
          </Route>

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.USERS_READ} />}>
            <Route path="/admin/users" element={<UserManagement />} />
          </Route>

          <Route path="*" element={<p>Page not found</p>} />
        </Routes>

        <ActivityLog />
        <ToastContainer />
      </ToastProvider>
    </ActivityLogProvider>
  )
}

export default App
