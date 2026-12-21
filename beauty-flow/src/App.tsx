import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import './i18n';
import { useInterfaceStore } from './features/interface/store';
import { useThemeColors } from './hooks/useThemeColors';
import { Toast } from './components/Toast';
import { AuthGuard, PublicOnlyGuard } from './features/auth/components/AuthGuard';
import ErrorBoundary from './components/ErrorBoundary';
import LandingPage from './features/marketing/pages/LandingPage';
import { Allowed, OwnerOnly, StaffOnly } from './features/staff/RouteGuards';
import { URL_LANGS, localePath, pageLang, publicLang } from './utils/locale';

type Module = Promise<{ default: React.ComponentType }>;
/** Code-split page: only the landing page ships in the entry chunk. */
const page = (load: () => Module) => { const C = React.lazy(load); return <React.Suspense fallback={null}><C /></React.Suspense>; };
const named = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) => page(() => load().then((m) => ({ default: m[name] })));

const MainLayout = page(() => import('./layouts/MainLayout'));
const DashboardPage = page(() => import('./features/dashboard/DashboardPage'));
const ClientsPage = page(() => import('./features/clients/ClientsPage'));
const ServicesPage = page(() => import('./features/services/ServicesPage'));
const AppointmentsPage = page(() => import('./features/appointments/AppointmentsPage'));
const AppointmentHistoryPage = page(() => import('./features/appointments/AppointmentHistoryPage'));
const TeamPage = page(() => import('./features/team/TeamPage'));
const ProductsPage = page(() => import('./features/services/ProductsPage'));
const InterfacePage = page(() => import('./features/interface/InterfacePage'));
const ProfilePage = page(() => import('./features/profile/ProfilePage'));
const PublicAppointmentManager = named(() => import('./features/public/components/PublicAppointmentManager'), 'PublicAppointmentManager');
const PublicAppointmentList = page(() => import('./features/public/components/PublicAppointmentList'));
const SalonPage = page(() => import('./features/public/SalonPage'));
const DepositReturn = page(() => import('./features/public/components/DepositReturn'));
const WaitlistManagePage = page(() => import('./features/public/WaitlistManagePage'));
const SubscriptionPage = named(() => import('./features/subscription/SubscriptionPage'), 'SubscriptionPage');
const LoginPage = named(() => import('./features/auth/pages/LoginPage'), 'LoginPage');
const RegisterPage = named(() => import('./features/auth/pages/RegisterPage'), 'RegisterPage');
const ForgotPasswordPage = named(() => import('./features/auth/pages/ForgotPasswordPage'), 'ForgotPasswordPage');
const ResetPasswordPage = named(() => import('./features/auth/pages/ResetPasswordPage'), 'ResetPasswordPage');
const VerifyEmailPage = named(() => import('./features/auth/pages/VerifyEmailPage'), 'VerifyEmailPage');
const PricingPage = page(() => import('./features/marketing/pages/PricingPage'));
const PrivacyPage = page(() => import('./features/marketing/pages/PrivacyPage'));
const DirectoryPage = page(() => import('./features/directory/DirectoryPage'));
const GuidesIndexPage = page(() => import('./features/guides/GuidesIndexPage'));
const GuidePage = page(() => import('./features/guides/GuidePage'));
const BlogIndexPage = page(() => import('./features/blog/BlogIndexPage'));
const BlogPostPage = page(() => import('./features/blog/BlogPostPage'));
const AdminPage = page(() => import('./features/admin/AdminPage'));
const EmployeeFilePage = page(() => import('./features/team/EmployeeFilePage'));
const InvitationPage = page(() => import('./features/staff/InvitationPage'));
const MyPlanningPage = page(() => import('./features/staff/MyPlanningPage'));
const MyLeavesPage = page(() => import('./features/staff/MyLeavesPage'));
const MyProfilePage = page(() => import('./features/staff/MyProfilePage'));
// Dev server only: every public layout variant on one page (/dev/layouts).
const DevLayouts = import.meta.env.DEV ? page(() => import('./features/public/dev/LayoutsPage')) : null;
// Supplier marketplace: loaded on demand (salons never download the supplier space)
const SupplierSpace = page(() => import('./features/marketplace/supplier/SupplierSpace'));
const SupplierApply = page(() => import('./features/marketplace/ApplyPage'));
const MarketPaymentReturn = page(() => import('./features/marketplace/salon/PaymentReturn'));

/** Indexable public pages, once unprefixed (fr) and once per language prefix. */
const publicRoutes = (base: string) => [
  <Route key={base} path={base || '/'} element={<LandingPage />} />,
  <Route key={`${base}/pricing`} path={`${base}/pricing`} element={PricingPage} />,
  <Route key={`${base}/privacy`} path={`${base}/privacy/:country?`} element={PrivacyPage} />,
  <Route key={`${base}/salons`} path={`${base}/salons/:a?/:b?`} element={DirectoryPage} />,
  <Route key={`${base}/guides`} path={`${base}/guides`} element={GuidesIndexPage} />,
  <Route key={`${base}/guides/:slug`} path={`${base}/guides/:slug`} element={GuidePage} />,
  <Route key={`${base}/blog`} path={`${base}/blog`} element={BlogIndexPage} />,
  <Route key={`${base}/blog/:slug`} path={`${base}/blog/:slug`} element={BlogPostPage} />,
];

/** Public pages: the URL prefix sets the language (an unprefixed page is sent to the visitor's saved choice); other pages: the saved choice. */
function LangSync() {
  const { pathname, search, hash } = useLocation();
  const { i18n } = useTranslation();
  const lng = pageLang(pathname);
  useEffect(() => {
    if (lng && lng !== i18n.resolvedLanguage) i18n.changeLanguage(lng);
  }, [lng, i18n]);
  return publicLang(pathname) === 'fr' && lng !== 'fr' ? <Navigate to={localePath(pathname, lng) + search + hash} replace /> : null;
}

export const App: React.FC = () => {
  const { t } = useTranslation('common');
  const checkImages = useInterfaceStore((state) => state.checkImages);
  
  // Apply theme colors
  useThemeColors();

  useEffect(() => {
    checkImages();
  }, [checkImages]);

  return (
    <ErrorBoundary>
      <Router>
        <LangSync />
        <Routes>
        {/* Marketing routes - MUST BE FIRST to catch "/" */}
        {['', ...URL_LANGS.map((l) => `/${l}`)].flatMap(publicRoutes)}
        <Route path="/login" element={<Navigate to="/auth/login" replace />} />
        <Route path="/register" element={<Navigate to="/auth/register" replace />} />

        {/* Public routes */}
        <Route path="salon/:slug" element={SalonPage} />
        <Route path="salon/:slug/appointments/list" element={PublicAppointmentList} />
        <Route path="appointment/:token" element={PublicAppointmentManager} />
        {/* SATIM sends the client back here after paying an online deposit */}
        <Route path="booking/payment-return" element={DepositReturn} />
        <Route path="waitlist/:token" element={WaitlistManagePage} />
        {/* Alias used by emails */}
        <Route path="modify-appointment/:token" element={PublicAppointmentManager} />
        <Route path="appointments/list" element={PublicAppointmentList} />
        {DevLayouts && <Route path="dev/layouts" element={DevLayouts} />}
        {/* Targets of the password-reset and verification e-mails */}
        <Route path="reset-password" element={ResetPasswordPage} />
        <Route path="verify-email" element={VerifyEmailPage} />
        {/* Target of the staff invitation e-mail */}
        <Route path="invitation/:token" element={InvitationPage} />
        {/* Supplier marketplace: public "Devenir fournisseur" signup */}
        <Route path="devenir-fournisseur" element={SupplierApply} />

        {/* Authentication routes */}
        <Route path="auth" element={<PublicOnlyGuard />}>
          <Route path="login" element={LoginPage} />
          <Route path="register" element={RegisterPage} />
          <Route path="forgot-password" element={ForgotPasswordPage} />
          <Route path="*" element={<Navigate to="/auth/login" replace />} />
        </Route>

        {/* Protected routes */}
        <Route element={<AuthGuard />}>
          {/* Supplier space (own layout) */}
          <Route path="fournisseur/*" element={SupplierSpace} />
          <Route element={MainLayout}>
            {/* Owner pages: a staff login is sent to "Mon planning" (the API refuses their calls anyway) */}
            <Route path="dashboard" element={<OwnerOnly>{DashboardPage}</OwnerOnly>} />
            <Route path="clients" element={<Allowed perm="viewClients">{ClientsPage}</Allowed>} />
            <Route path="services" element={<Allowed perm="manageServices">{ServicesPage}</Allowed>} />
            <Route path="appointments" element={<OwnerOnly>{AppointmentsPage}</OwnerOnly>} />
            <Route path="appointments/history" element={<OwnerOnly>{AppointmentHistoryPage}</OwnerOnly>} />
            <Route path="team" element={<OwnerOnly>{TeamPage}</OwnerOnly>} />
            <Route path="team/:id/file" element={<OwnerOnly>{EmployeeFilePage}</OwnerOnly>} />
            <Route path="products" element={<Allowed perm="manageProducts">{ProductsPage}</Allowed>} />
            <Route path="interface" element={<OwnerOnly>{InterfacePage}</OwnerOnly>} />
            <Route path="profile" element={<OwnerOnly>{ProfilePage}</OwnerOnly>} />
            <Route path="subscription" element={<OwnerOnly>{SubscriptionPage}</OwnerOnly>} />
            <Route path="admin" element={<OwnerOnly>{AdminPage}</OwnerOnly>} />
            {/* SATIM sends the salon back here after paying a supplier order */}
            <Route path="marketplace/payment-return" element={<OwnerOnly>{MarketPaymentReturn}</OwnerOnly>} />
            {/* Staff space */}
            <Route path="my-planning" element={<StaffOnly>{MyPlanningPage}</StaffOnly>} />
            <Route path="my-leaves" element={<StaffOnly>{MyLeavesPage}</StaffOnly>} />
            <Route path="my-profile" element={<StaffOnly>{MyProfilePage}</StaffOnly>} />
          </Route>
        </Route>

        {/* Default redirection */}
        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toast />
      </Router>
    </ErrorBoundary>
  );
};

export default App;
