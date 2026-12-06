import { describe, expect, it } from 'vitest';
import { GUIDE_CATEGORIES, GUIDE_PAGES, guideForMenu, normalizeMenuTitle, pagesIn } from './gameGuide';

describe('game guide', () => {
    it('has unique page ids', () => {
        const ids = GUIDE_PAGES.map((p) => p.id);
        expect(new Set(ids).size).toEqual(ids.length);
    });

    it('gives every page a summary and sub-pages with text', () => {
        for (const page of GUIDE_PAGES) {
            expect(page.summary.length).toBeGreaterThan(20);
            expect(page.sections.length).toBeGreaterThan(0);
            for (const sec of page.sections) {
                expect(sec.heading.length).toBeGreaterThan(0);
                expect(sec.lines.length).toBeGreaterThan(0);
            }
        }
    });

    it('fills every category', () => {
        for (const cat of GUIDE_CATEGORIES) {
            expect(pagesIn(cat).length).toBeGreaterThan(0);
        }
    });

    it('lists each menu title on one page only, already normalized', () => {
        const seen = new Map<string, string>();
        for (const page of GUIDE_PAGES) {
            for (const menu of page.menus) {
                expect(normalizeMenuTitle(menu)).toEqual(menu);
                expect([ menu, seen.get(menu) ]).toEqual([ menu, undefined ]);
                seen.set(menu, page.id);
            }
        }
    });

    it('strips live values from menu titles', () => {
        expect(normalizeMenuTitle('MAILBOX (3 NEW)')).toEqual('MAILBOX');
        expect(normalizeMenuTitle('WORLD TIER 2')).toEqual('WORLD TIER');
        expect(normalizeMenuTitle('BUY  500G')).toEqual('BUY');
        expect(normalizeMenuTitle('KEYSTONE +4')).toEqual('KEYSTONE');
        expect(normalizeMenuTitle('Greater Rift 3')).toEqual('GREATER RIFT');
    });

    it('finds the page for a live menu title', () => {
        expect(guideForMenu('MAILBOX (3 NEW)')?.id).toEqual('housing');
        expect(guideForMenu('WORLD TIER 2')?.id).toEqual('tier');
        expect(guideForMenu('NOT A MENU')).toBeUndefined();
    });
});
