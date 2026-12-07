/**
 * «Escritorio» — the desk on a computer: the screen, where the UI capture lives, and the boxes capture probed
 * (layout.json, in screen points) that the film frames by.
 */
import type { Roi } from '../../../../engine/framing';
import layoutJson from './layout.json';

/**
 * A laptop's display (1440 × 900 pt at 2×, a 13–14" class screen): the web app's «Escritorio» fills it, the
 * browser's own chrome left out (the app is the picture). A thin black bezel, small corners, a thin lid.
 */
export const SCREEN = { width: 1440, height: 900, scale: 2, radius: 10, bezel: 14, thickness: 12 };
export const UI_DIR = 'projects/hashmrk/films/escritorio/ui';

export const layout = layoutJson as Record<string, Roi & { t: number }>;
