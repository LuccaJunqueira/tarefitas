"use client";

import { ClipboardList, House, SlidersHorizontal, Users } from 'lucide-react';
import { FloatingNav, type FloatingNavItem } from '@tarefitas/ui';
import { usePathname } from 'next/navigation';
import {
  CHILDREN_PATH,
  PARENT_HOME_PATH,
  SETTINGS_PATH,
  TASKS_PATH,
} from '@/shared/routes';

const ITEMS: FloatingNavItem[] = [
  { href: PARENT_HOME_PATH, label: 'Painel', icon: <House size={20} strokeWidth={2.2} /> },
  { href: TASKS_PATH, label: 'Tarefas', icon: <ClipboardList size={20} strokeWidth={2.2} /> },
  { href: CHILDREN_PATH, label: 'Crianças', icon: <Users size={20} strokeWidth={2.2} /> },
  {
    href: SETTINGS_PATH,
    label: 'Ajustes',
    icon: <SlidersHorizontal size={20} strokeWidth={2.2} />,
  },
];

export function ParentNav() {
  const pathname = usePathname();
  return <FloatingNav items={ITEMS} currentPath={pathname ?? undefined} />;
}
