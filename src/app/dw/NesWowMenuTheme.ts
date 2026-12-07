/**
 * NES / classic MMORPG menu presentation API.
 * Shared palette and drawing helpers for nested menus, submenus and HUD panels.
 */
export const NES_WOW_MENU_THEME = {
    overlay: 'rgba(3, 8, 20, 0.78)',
    panel: '#07152d',
    panelRaised: '#0d2344',
    panelInset: '#040d1d',
    gold: '#e6b84c',
    goldBright: '#ffdc70',
    goldShadow: '#75501e',
    borderInner: '#9c7430',
    text: '#f3ead2',
    textMuted: '#aebbd0',
    accent: '#63b8ff',
    selected: 'rgba(230, 184, 76, 0.22)',
    danger: '#d85b54',
    success: '#76c879',
} as const;

export type MenuPanelKind = 'main' | 'submenu' | 'dialog' | 'tooltip';

export interface MenuPanelRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface MenuInputHint {
    action: string;
    keyboard: string;
    playstation: string;
    xbox: string;
}

export const MENU_INPUT_HINTS: readonly MenuInputHint[] = [
    { action: 'SELECT', keyboard: 'Z / ENTER', playstation: 'CROSS', xbox: 'A' },
    { action: 'BACK', keyboard: 'X / ESC', playstation: 'CIRCLE', xbox: 'B' },
    { action: 'MOVE', keyboard: 'ARROWS', playstation: 'D-PAD', xbox: 'D-PAD' },
    { action: 'PAGE', keyboard: 'Q / E', playstation: 'L1 / R1', xbox: 'LB / RB' },
];

/** Paints a dimmed, still-visible world behind the active menu. */
export const drawMenuBackdrop = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.save();
    ctx.fillStyle = NES_WOW_MENU_THEME.overlay;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
};

/** Paints a layered pixel-art panel; no rounded corners or smoothing. */
export const drawMenuPanel = (ctx: CanvasRenderingContext2D, rect: MenuPanelRect, kind: MenuPanelKind = 'main') => {
    const t = NES_WOW_MENU_THEME;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = kind === 'tooltip' ? t.panelInset : t.panel;
    ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    ctx.strokeStyle = t.goldShadow;
    ctx.lineWidth = 3;
    ctx.strokeRect(rect.x + 1.5, rect.y + 1.5, rect.width - 3, rect.height - 3);
    ctx.strokeStyle = t.gold;
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x + 4.5, rect.y + 4.5, rect.width - 9, rect.height - 9);
    ctx.restore();
};

/** Paints the gold selection plate used by keyboard, mouse and controller navigation. */
export const drawMenuSelection = (ctx: CanvasRenderingContext2D, rect: MenuPanelRect) => {
    ctx.save();
    ctx.fillStyle = NES_WOW_MENU_THEME.selected;
    ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    ctx.strokeStyle = NES_WOW_MENU_THEME.goldBright;
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x + 1, rect.y + 1, rect.width - 2, rect.height - 2);
    ctx.restore();
};

/** Shared labels for the WoW-like menu hierarchy. */
export const MAIN_MENU_SECTIONS = [
    'CHARACTER', 'INVENTORY', 'SKILLS & TALENTS', 'QUEST LOG', 'WORLD MAP',
    'DUNGEON FINDER', 'RAID FINDER', 'SOCIAL & GUILD', 'COLLECTIONS',
    'ACHIEVEMENTS', 'SETTINGS', 'EXIT TO TITLE',
] as const;
