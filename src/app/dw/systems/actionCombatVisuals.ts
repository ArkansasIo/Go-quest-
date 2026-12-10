/** Lightweight canvas presentation helpers for top-down action combat. */
export type CombatVisualKind = 'physical' | 'fire' | 'ice' | 'lightning' | 'arcane' | 'holy' | 'poison' | 'shadow';

const PALETTE: Record<CombatVisualKind, string> = {
    physical: '#fff0b0', fire: '#ff7138', ice: '#8deaff', lightning: '#fff36a',
    arcane: '#c49aff', holy: '#fff4bd', poison: '#9be35b', shadow: '#a58acb',
};

/** Draws a directional, animated weapon trail. Progress is normalized from 0 to 1. */
export function drawWeaponTrail(
    ctx: CanvasRenderingContext2D, x: number, y: number, cell: number,
    faceX: number, faceY: number, progress: number, heavy = false,
): void {
    const angle = Math.atan2(faceY, faceX);
    const fade = Math.max(0, 1 - progress);
    const reach = cell * (heavy ? 1.5 : 1.15);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = fade;
    ctx.lineCap = 'round';
    ctx.strokeStyle = heavy ? '#ffbd65' : '#fff4c4';
    ctx.lineWidth = Math.max(2, cell * (heavy ? 0.2 : 0.12));
    ctx.beginPath();
    ctx.arc(0, 0, reach, -0.92 + progress * 0.35, 0.92 - progress * 0.35);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, cell * 0.035);
    ctx.beginPath();
    ctx.arc(0, 0, reach * 0.82, -0.78 + progress * 0.35, 0.78 - progress * 0.35);
    ctx.stroke();
    if (heavy) {
        ctx.fillStyle = '#fff0b0';
        for (let i = 0; i < 4; i++) {
            const a = -0.65 + i * 0.43;
            ctx.fillRect(Math.cos(a) * reach, Math.sin(a) * reach, Math.max(2, cell * 0.07), Math.max(2, cell * 0.07));
        }
    }
    ctx.restore();
}

/** Element-coded burst used for spell impacts, critical hits, and boss ability feedback. */
export function drawImpactBurst(
    ctx: CanvasRenderingContext2D, x: number, y: number, radius: number,
    kind: CombatVisualKind, progress: number,
): void {
    const color = PALETTE[kind];
    const p = Math.max(0, Math.min(1, progress));
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, radius * 0.08);
    ctx.beginPath();
    ctx.arc(x, y, radius * (0.25 + p * 0.75), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color;
    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const r = radius * (0.2 + p * 0.8);
        ctx.fillRect(x + Math.cos(a) * r - 1, y + Math.sin(a) * r - 1, 2, 2);
    }
    ctx.restore();
}

/** Ground telegraph for hostile AoE: expanding warning ring plus a stable boundary. */
export function drawHostileTelegraph(
    ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, progress: number,
): void {
    const p = Math.max(0, Math.min(1, progress));
    ctx.save();
    ctx.fillStyle = 'rgba(255,45,45,0.16)';
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ff665c';
    ctx.lineWidth = Math.max(1, radius * 0.045);
    ctx.beginPath(); ctx.arc(x, y, radius * (0.12 + p * 0.88), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
}
