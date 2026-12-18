import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  CalendarDays,
  FileBadge,
  FileCheck2,
  FileX2,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  Settings,
  ShieldAlert,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';

interface AdminLayoutProps {
  currentPath: string;
  breadcrumb: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}

export function AdminLayout({
  currentPath,
  breadcrumb,
  onNavigate,
  children,
}: AdminLayoutProps) {
  const { admin, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!admin) return null;

  const can = (perm: string) =>
    admin.roleName === 'Super Admin' || admin.permissions.includes(perm);

  const navGroups = [
    {
      heading: 'Overview',
      items: [
        { label: 'Dashboard', path: '/admin', icon: LayoutDashboard, show: true },
        { label: 'Reports & Analytics', path: '/admin/reports', icon: BarChart3, show: can('reports:export') },
      ],
    },
    {
      heading: 'Credentials',
      items: [
        { label: 'Events', path: '/admin/events', icon: CalendarDays, show: admin.roleName !== 'Verification Officer' },
        { label: 'Participants', path: '/admin/participants', icon: Users, show: can('participants:manage') },
        { label: 'Certificate Templates', path: '/admin/templates', icon: FileBadge, show: can('templates:manage') },
        { label: 'Issue Certificates', path: '/admin/issue', icon: Award, show: can('certificates:issue') },
        { label: 'All Certificates', path: '/admin/certificates', icon: FileCheck2, show: can('certificates:view') },
        { label: 'Revoked Certificates', path: '/admin/revoked', icon: FileX2, show: can('certificates:view') },
      ],
    },
    {
      heading: 'Governance',
      items: [
        { label: 'Admin Users & Roles', path: '/admin/users', icon: ShieldAlert, show: can('users:manage') },
        { label: 'Activity Logs', path: '/admin/logs', icon: ScrollText, show: can('logs:view') },
        { label: 'System Settings', path: '/admin/settings', icon: Settings, show: can('settings:manage') },
        { label: 'My Profile & Sessions', path: '/admin/profile', icon: UserCog, show: true },
      ],
    },
  ];

  const handleNav = (path: string) => {
    setSidebarOpen(false);
    onNavigate(path);
  };

  const handleLogout = async () => {
    await logout();
    onNavigate('/admin/login');
  };

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#0B2545] text-white">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
        <button
          type="button"
          onClick={() => handleNav('/admin')}
          className="text-left cursor-pointer"
        >
          <div className="font-editorial text-lg font-bold tracking-tight text-white">
            SiBACom Admin
          </div>
          <div className="text-[11px] text-slate-300">Sukkur IBA University</div>
        </button>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded text-slate-300 hover:text-white"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {navGroups.map((group) => {
          const visible = group.items.filter((i) => i.show);
          if (visible.length === 0) return null;
          return (
            <div key={group.heading}>
              <div className="px-3 mb-2 text-[11px] font-semibold tracking-wider uppercase text-slate-400">
                {group.heading}
              </div>
              <div className="space-y-0.5">
                {visible.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.path === '/admin'
                      ? currentPath === '/admin'
                      : currentPath.startsWith(item.path);
                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => handleNav(item.path)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-white/15 text-white font-semibold'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-2">
        <div className="text-xs">
          <div className="font-semibold text-white truncate">{admin.fullName}</div>
          <div className="text-slate-300 truncate">{admin.roleName}</div>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="flex-1 px-2.5 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 rounded text-slate-100 cursor-pointer"
          >
            Public Site
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="px-2.5 py-1.5 text-xs font-medium bg-[#8B1E2B] hover:bg-[#a12332] rounded text-white flex items-center gap-1 cursor-pointer"
            aria-label="Sign out"
          >
            <LogOut className="w-3.5 h-3.5" />
            Exit
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-10">{SidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-md text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-medium text-slate-500 truncate">
              <span className="text-[#0B2545] font-semibold">Admin</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="text-slate-900">{breadcrumb}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/admin/issue')}
              className="px-3.5 py-2 bg-[#0B2545] text-white text-xs font-semibold rounded-md hover:bg-[#133866] whitespace-nowrap cursor-pointer"
            >
              Issue Certificate
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
