import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { PublicLayout } from './components/public/PublicLayout.tsx';
import { HomePage, type PublicOverviewData } from './components/public/HomePage.tsx';
import { AboutPage } from './components/public/AboutPage.tsx';
import { VerifyPage } from './components/public/VerifyPage.tsx';
import { StudentDownloadPage } from './components/public/StudentDownloadPage.tsx';
import { PublicCertificateViewPage } from './components/public/PublicCertificateViewPage.tsx';
import { NotFoundPage } from './components/public/NotFoundPage.tsx';
import { AdminLoginPage } from './components/admin/AdminLoginPage.tsx';
import { AdminLayout } from './components/admin/AdminLayout.tsx';
import { AdminDashboardPage } from './components/admin/AdminDashboardPage.tsx';
import { AdminEventsPage } from './components/admin/AdminEventsPage.tsx';
import { AdminParticipantsPage } from './components/admin/AdminParticipantsPage.tsx';
import { AdminTemplatesPage } from './components/admin/AdminTemplatesPage.tsx';
import { TemplateDesignerPage } from './components/admin/TemplateDesignerPage.tsx';
import { IssueCertificatesPage } from './components/admin/IssueCertificatesPage.tsx';
import { AllCertificatesPage } from './components/admin/AllCertificatesPage.tsx';
import { ReportsAnalyticsPage } from './components/admin/ReportsAnalyticsPage.tsx';
import { AdminUsersPage } from './components/admin/AdminUsersPage.tsx';
import { ActivityLogsPage } from './components/admin/ActivityLogsPage.tsx';
import { SystemSettingsPage } from './components/admin/SystemSettingsPage.tsx';
import { AdminProfilePage } from './components/admin/AdminProfilePage.tsx';

function PortalRouter() {
  const { admin, loading } = useAuth();
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');
  const [publicMeta, setPublicMeta] = useState<{
    institutionName: string;
    portalName: string;
    contactEmail: string;
  }>({
    institutionName: 'Sukkur IBA University',
    portalName: 'SiBACom',
    contactEmail: 'sibacom@iba-suk.edu.pk',
  });

  useEffect(() => {
    const onPopState = () => {
      setPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextUrl: string) => {
    const parsed = new URL(nextUrl, window.location.origin);
    if (parsed.pathname + parsed.search !== window.location.pathname + window.location.search) {
      window.history.pushState({}, '', parsed.pathname + parsed.search);
    }
    setPath(parsed.pathname);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOverviewLoaded = useCallback((data: PublicOverviewData) => {
    setPublicMeta({
      institutionName: data.settings.institutionName,
      portalName: data.settings.portalName.replace(' Certificate Portal', '') || 'SiBACom',
      contactEmail: data.settings.contactEmail,
    });
  }, []);

  // Admin routes
  if (path === '/admin/login') {
    if (admin && !loading) {
      return (
        <AdminLayout currentPath="/admin" breadcrumb="Dashboard" onNavigate={navigate}>
          <AdminDashboardPage onNavigate={navigate} />
        </AdminLayout>
      );
    }
    return <AdminLoginPage onNavigate={navigate} />;
  }

  if (path === '/admin' || path.startsWith('/admin/')) {
    if (loading) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
          Verifying administrator session...
        </div>
      );
    }
    if (!admin) {
      return <AdminLoginPage onNavigate={navigate} />;
    }

    const templateEditMatch = path.match(/^\/admin\/templates\/(\d+)\/edit$/);

    let breadcrumb = 'Dashboard';
    let content: React.ReactNode = <AdminDashboardPage onNavigate={navigate} />;

    if (path === '/admin') {
      breadcrumb = 'Dashboard';
      content = <AdminDashboardPage onNavigate={navigate} />;
    } else if (path === '/admin/events') {
      breadcrumb = 'Events Management';
      content = <AdminEventsPage onNavigate={navigate} />;
    } else if (path === '/admin/participants') {
      breadcrumb = 'Participants Management';
      content = <AdminParticipantsPage onNavigate={navigate} />;
    } else if (path === '/admin/templates') {
      breadcrumb = 'Certificate Templates';
      content = <AdminTemplatesPage onNavigate={navigate} />;
    } else if (path === '/admin/templates/new') {
      breadcrumb = 'Template Designer';
      content = <TemplateDesignerPage onNavigate={navigate} />;
    } else if (templateEditMatch) {
      breadcrumb = 'Template Designer';
      content = (
        <TemplateDesignerPage
          templateId={Number(templateEditMatch[1])}
          onNavigate={navigate}
        />
      );
    } else if (path === '/admin/issue') {
      breadcrumb = 'Issue Certificates';
      content = <IssueCertificatesPage onNavigate={navigate} />;
    } else if (path === '/admin/certificates') {
      breadcrumb = 'All Certificates';
      content = <AllCertificatesPage onNavigate={navigate} />;
    } else if (path === '/admin/revoked') {
      breadcrumb = 'Revoked Certificates';
      content = <AllCertificatesPage onlyRevoked onNavigate={navigate} />;
    } else if (path === '/admin/reports') {
      breadcrumb = 'Reports & Analytics';
      content = <ReportsAnalyticsPage />;
    } else if (path === '/admin/users') {
      breadcrumb = 'Admin Users & Roles';
      content = <AdminUsersPage />;
    } else if (path === '/admin/logs') {
      breadcrumb = 'Activity & Verification Logs';
      content = <ActivityLogsPage />;
    } else if (path === '/admin/settings') {
      breadcrumb = 'System Settings';
      content = <SystemSettingsPage />;
    } else if (path === '/admin/profile') {
      breadcrumb = 'My Profile & Sessions';
      content = <AdminProfilePage />;
    } else {
      breadcrumb = 'Not Found';
      content = <NotFoundPage onNavigate={navigate} />;
    }

    return (
      <AdminLayout currentPath={path} breadcrumb={breadcrumb} onNavigate={navigate}>
        {content}
      </AdminLayout>
    );
  }

  // Public routes
  const verifyMatch = path.match(/^\/verify\/(.+)$/);
  const certViewMatch = path.match(/^\/certificate\/(.+)$/);

  let publicContent: React.ReactNode;
  if (path === '/') {
    publicContent = <HomePage onNavigate={navigate} onOverviewLoaded={handleOverviewLoaded} />;
  } else if (path === '/about') {
    publicContent = <AboutPage onNavigate={navigate} />;
  } else if (path === '/verify') {
    publicContent = <VerifyPage onNavigate={navigate} />;
  } else if (path === '/download') {
    publicContent = <StudentDownloadPage onNavigate={navigate} />;
  } else if (verifyMatch) {
    publicContent = (
      <VerifyPage initialCode={decodeURIComponent(verifyMatch[1])} onNavigate={navigate} />
    );
  } else if (certViewMatch) {
    publicContent = (
      <PublicCertificateViewPage
        code={decodeURIComponent(certViewMatch[1])}
        onNavigate={navigate}
      />
    );
  } else {
    publicContent = <NotFoundPage onNavigate={navigate} />;
  }

  return (
    <PublicLayout
      currentPath={path}
      onNavigate={navigate}
      institutionName={publicMeta.institutionName}
      portalName={publicMeta.portalName}
      contactEmail={publicMeta.contactEmail}
    >
      {publicContent}
    </PublicLayout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <PortalRouter />
    </AuthProvider>
  );
}
