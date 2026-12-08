import { describe, expect, it } from 'vitest';
import { compassCaption, compassReading, pickCompassQuest } from './questCompass';

describe('quest compass', () => {
    it('points north, east, south and west by bearing', () => {
        expect(compassReading(10, 10, 0, 10)).toEqual({ bearing: 0, point: 'N', dist: 10 });
        expect(compassReading(10, 10, 10, 20)).toEqual({ bearing: 90, point: 'E', dist: 10 });
        expect(compassReading(10, 10, 20, 10)).toEqual({ bearing: 180, point: 'S', dist: 10 });
        expect(compassReading(10, 10, 10, 0)).toEqual({ bearing: 270, point: 'W', dist: 10 });
    });

    it('names the points in between', () => {
        expect(compassReading(10, 10, 0, 20).point).toEqual('NE');
        expect(compassReading(10, 10, 0, 14).point).toEqual('NNE');
        expect(compassReading(10, 10, 20, 0).point).toEqual('SW');
    });

    it('says HERE when standing on the target', () => {
        expect(compassReading(5, 5, 5, 5)).toEqual({ bearing: 0, point: 'HERE', dist: 0 });
    });

    it('follows the chosen quest, else the first with a place, else the first', () => {
        const a = { id: 'a', title: 'A' };
        const b = { id: 'b', title: 'B', target: { row: 1, col: 1 } };
        expect(pickCompassQuest('a', [ a, b ])?.id).toEqual('a');
        expect(pickCompassQuest(undefined, [ a, b ])?.id).toEqual('b');
        expect(pickCompassQuest('gone', [ a ])?.id).toEqual('a');
        expect(pickCompassQuest(undefined, [])).toBeUndefined();
    });

    it('explains itself under the dial', () => {
        expect(compassCaption(compassReading(0, 0, 0, 12), true)).toEqual('12 E');
        expect(compassCaption(compassReading(0, 0, 0, 1), true)).toEqual('YOU ARE HERE');
        expect(compassCaption(undefined, true)).toEqual('NO PLACE ON MAP');
        expect(compassCaption(undefined, false)).toEqual('FOLLOW OUTSIDE');
    });
});
