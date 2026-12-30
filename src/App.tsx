import { Navigate, Route, Routes } from 'react-router-dom'
import { homeForRole, useAuth } from './auth/AuthProvider'
import RequireRole from './auth/RequireRole'
import { AppShell } from './components/AppShell'
import LoginPage from './pages/Login'
import ClientHome from './features/client/ClientHome'
import ParcelList from './features/parcels/ParcelList'
import ParcelEditor from './features/parcels/ParcelEditor'
import QuoteWizard from './features/quotes/QuoteWizard'
import Checkout from './features/bookings/Checkout'
import ClientBookings from './features/bookings/ClientBookings'
import BookingDetail from './features/bookings/BookingDetail'
import InvoicesPage from './features/invoices/InvoicesPage'
import ProfilePage from './features/profile/ProfilePage'
import SettingsPage from './pages/Settings'
import NotificationsPage from './pages/Notifications'
import OperatorBoard from './features/operator/Board'
import OperatorJobs from './features/operator/OperatorJobs'
import OperatorJobDetail from './features/operator/OperatorJobDetail'
import OperatorMachines from './features/operator/OperatorMachines'
import OperatorEarnings from './features/operator/OperatorEarnings'
import AdminOverview from './features/admin/AdminOverview'
import AdminBookings from './features/admin/AdminBookings'
import AdminPricing from './features/admin/AdminPricing'
import AdminUsers from './features/admin/AdminUsers'
import SharedBookingPage from './pages/SharedBooking'
import HelpPage from './pages/HelpPage'
import TermsPage from './pages/TermsPage'
import PrivacyPage from './pages/PrivacyPage'
import CountryPage from './pages/CountryPage'
import ProposalPage from './pages/ProposalPage'
import OperatorAgenda from './features/operator/OperatorAgenda'
import FieldLogPage from './features/fieldlog/FieldLogPage'
import { Icon } from './components/Icon'
import { UpdateBanner } from './components/UpdateBanner'

function RootRedirect() {
  const { profile, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
        <Icon name="loader" size={24} className="animate-spin text-primary" />
      </div>
    )
  }
  if (!profile) return <Navigate to="/login" replace />
  return <Navigate to={homeForRole(profile.role)} replace />
}

export default function App() {
  return (
    <>
      <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/s/:token" element={<SharedBookingPage />} />
      <Route path="/aiuto" element={<HelpPage />} />
      <Route path="/termini" element={<TermsPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/paese" element={<CountryPage />} />
      <Route path="/p/:token" element={<ProposalPage />} />
      <Route path="/" element={<RootRedirect />} />

      <Route element={<RequireRole roles={['committente']} />}>
        <Route element={<AppShell />}>
          <Route path="/c" element={<ClientHome />} />
          <Route path="/c/parcels" element={<ParcelList />} />
          <Route path="/c/parcels/new" element={<ParcelEditor />} />
          <Route path="/c/parcels/:id" element={<ParcelEditor />} />
          <Route path="/c/quote/:parcelId" element={<QuoteWizard />} />
          <Route path="/c/checkout/:bookingId" element={<Checkout />} />
          <Route path="/c/bookings" element={<ClientBookings />} />
          <Route path="/c/bookings/:id" element={<BookingDetail />} />
          <Route path="/c/invoices" element={<InvoicesPage />} />
          <Route path="/c/quaderno" element={<FieldLogPage />} />
          <Route path="/c/profile" element={<ProfilePage />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['contoterzista']} />}>
        <Route element={<AppShell />}>
          <Route path="/o" element={<OperatorBoard />} />
          <Route path="/o/agenda" element={<OperatorAgenda />} />
          <Route path="/o/jobs" element={<OperatorJobs />} />
          <Route path="/o/jobs/:id" element={<OperatorJobDetail />} />
          <Route path="/o/machines" element={<OperatorMachines />} />
          <Route path="/o/earnings" element={<OperatorEarnings />} />
          <Route path="/o/profile" element={<ProfilePage />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['admin']} />}>
        <Route element={<AppShell />}>
          <Route path="/a" element={<AdminOverview />} />
          <Route path="/a/bookings" element={<AdminBookings />} />
          <Route path="/a/bookings/:id" element={<BookingDetail />} />
          <Route path="/a/pricing" element={<AdminPricing />} />
          <Route path="/a/users" element={<AdminUsers />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['committente', 'contoterzista', 'admin']} />}>
        <Route element={<AppShell />}>
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <UpdateBanner />
    </>
  )
}