import {
  BarChart3,
  Bell,
  BookOpen,
  Bookmark,
  Calendar,
  CheckSquare,
  FileText,
  GraduationCap,
  Home,
  Inbox,
  Settings,
  Target,
  Timer,
} from 'lucide-react';
import type { ComponentType } from 'react';

export interface NavItem {
  label: string;
  path: string;
  icon: ComponentType<{ className?: string }>;
  shortcut?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Home', path: '/', icon: Home, shortcut: 'G H' },
      { label: 'Inbox', path: '/inbox', icon: Inbox, shortcut: 'G I' },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { label: 'Notes', path: '/notes', icon: FileText, shortcut: 'G N' },
      { label: 'Tasks', path: '/tasks', icon: CheckSquare, shortcut: 'G T' },
      { label: 'Reminders', path: '/reminders', icon: Bell, shortcut: 'G R' },
      { label: 'Calendar', path: '/calendar', icon: Calendar, shortcut: 'G C' },
    ],
  },
  {
    label: 'Growth',
    items: [
      { label: 'Goals', path: '/goals', icon: Target, shortcut: 'G G' },
      { label: 'Learning', path: '/learning', icon: GraduationCap, shortcut: 'G L' },
      { label: 'Focus', path: '/focus', icon: Timer, shortcut: 'G F' },
      { label: 'Journal', path: '/journal', icon: BookOpen, shortcut: 'G J' },
      { label: 'Resources', path: '/resources', icon: Bookmark },
    ],
  },
  {
    label: 'Insights',
    items: [
      { label: 'Analytics', path: '/analytics', icon: BarChart3, shortcut: 'G A' },
      { label: 'Settings', path: '/settings', icon: Settings, shortcut: 'G S' },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
