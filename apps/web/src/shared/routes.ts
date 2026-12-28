export const APP_NAME = 'Tarefitas';

export const PARENT_HOME_PATH = '/painel';
export const TASKS_PATH = '/tarefas';
export const CHILDREN_PATH = '/criancas';
export const SETTINGS_PATH = '/configuracoes';
export const CHILD_HOME_PATH = '/meu-dia';
export const CHILD_SETTINGS_PATH = '/meu-dia/configuracoes';

export const LOGIN_PATH = '/entrar';
export const SIGNUP_PATH = '/criar-conta';
export const FAMILY_SETUP_PATH = '/familia';
export const CHILD_LOGIN_PATH = '/crianca/entrar';
export const GUARDIAN_INVITE_PATH = '/convite';

export function childInvitePath(childId: string) {
  return `/crianca/${childId}/convite`;
}

export function isChildInvitePath(pathname: string) {
  return /^\/crianca\/[^/]+\/convite$/.test(pathname);
}

export function isParentPath(pathname: string) {
  return (
    pathname === PARENT_HOME_PATH ||
    pathname.startsWith('/painel') ||
    pathname.startsWith('/filho/') ||
    pathname === TASKS_PATH ||
    pathname.startsWith(`${TASKS_PATH}/`) ||
    pathname === CHILDREN_PATH ||
    pathname.startsWith(`${CHILDREN_PATH}/`) ||
    pathname === SETTINGS_PATH ||
    pathname.startsWith(`${SETTINGS_PATH}/`) ||
    pathname === FAMILY_SETUP_PATH ||
    pathname.startsWith('/familia')
  );
}

export function isChildPath(pathname: string) {
  return pathname === CHILD_HOME_PATH || pathname.startsWith('/meu-dia');
}

export function isPublicPath(pathname: string) {
  return (
    pathname === '/' ||
    pathname === LOGIN_PATH ||
    pathname === SIGNUP_PATH ||
    pathname === CHILD_LOGIN_PATH ||
    pathname === GUARDIAN_INVITE_PATH ||
    isChildInvitePath(pathname)
  );
}
