import {
  LayoutDashboard, Users, GraduationCap, Building2, BookOpen, CalendarClock, ClipboardList,
  BarChart3, FileSpreadsheet, UserCircle, Settings, ScanLine, History, Library,
  type LucideIcon,
} from 'lucide-react';
import type { TKey } from '@/i18n';
import type { Role } from '@/lib/types';

export interface NavItem { href: string; label: TKey; icon: LucideIcon; exact?: boolean }
export interface NavGroup { label?: TKey; items: NavItem[] }

export const NAV: Record<Role, NavGroup[]> = {
  admin: [
    { items: [{ href: '/admin', label: 'nav.dashboard', icon: LayoutDashboard, exact: true }] },
    {
      label: 'nav.group.people',
      items: [
        { href: '/admin/students', label: 'nav.students', icon: GraduationCap },
        { href: '/admin/doctors', label: 'nav.doctors', icon: Users },
      ],
    },
    {
      label: 'nav.group.academics',
      items: [
        { href: '/admin/academics', label: 'nav.academics', icon: Building2 },
        { href: '/admin/subjects', label: 'nav.subjects', icon: BookOpen },
      ],
    },
    {
      label: 'nav.group.attendance',
      items: [
        { href: '/admin/sessions', label: 'nav.sessions', icon: CalendarClock },
        { href: '/admin/records', label: 'nav.records', icon: ClipboardList },
        { href: '/admin/analytics', label: 'nav.analytics', icon: BarChart3 },
        { href: '/admin/reports', label: 'nav.reports', icon: FileSpreadsheet },
      ],
    },
  ],
  doctor: [
    { items: [{ href: '/doctor', label: 'nav.dashboard', icon: LayoutDashboard, exact: true }] },
    {
      label: 'nav.group.attendance',
      items: [
        { href: '/doctor/sessions', label: 'nav.sessions', icon: CalendarClock },
        { href: '/doctor/records', label: 'nav.records', icon: ClipboardList },
        { href: '/doctor/analytics', label: 'nav.analytics', icon: BarChart3 },
        { href: '/doctor/reports', label: 'nav.reports', icon: FileSpreadsheet },
      ],
    },
    { label: 'nav.group.teaching', items: [{ href: '/doctor/subjects', label: 'nav.mySubjects', icon: Library }] },
  ],
  student: [
    {
      items: [
        { href: '/student', label: 'nav.dashboard', icon: LayoutDashboard, exact: true },
        { href: '/student/scan', label: 'nav.scan', icon: ScanLine },
        { href: '/student/history', label: 'nav.history', icon: History },
        { href: '/student/subjects', label: 'nav.mySubjects', icon: BookOpen },
      ],
    },
  ],
};

export const ACCOUNT_NAV: NavItem[] = [
  { href: '/profile', label: 'nav.profile', icon: UserCircle },
  { href: '/settings', label: 'nav.settings', icon: Settings },
];

/** Which roles may open which route prefix (client guard; Firestore rules are the real enforcement). */
export function roleAllowed(path: string, role: Role): boolean {
  if (path.startsWith('/admin')) return role === 'admin';
  if (path.startsWith('/doctor') || path.startsWith('/present')) return role === 'doctor';
  if (path.startsWith('/student')) return role === 'student';
  return true;
}
