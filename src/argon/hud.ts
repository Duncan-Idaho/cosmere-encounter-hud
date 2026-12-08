import type { ArgonHud } from '../types/argon';

/** `ui.ARGON`, posé par Argon à `ready`. */
export const argonHud = () => (ui as unknown as { ARGON?: ArgonHud }).ARGON;
