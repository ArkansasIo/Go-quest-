import { describe, expect, it } from 'vitest';
import { FloodGate, formatChatLine, parseSystemLine, resolveWhisperTarget } from './chatRules';

describe('chatRules', () => {
    it('reads notices without ever finding a speaker', () => {
        expect(parseSystemLine('Auction: sold.')).toEqual({ channel: 'system', prefix: '*', text: 'Auction: sold.' });
        expect(parseSystemLine('[LFG] A group is ready.')).toEqual({ channel: 'lfg', prefix: '*', text: 'A group is ready.' });
        expect(parseSystemLine('[WORLD] A dragon wakes.').channel).toBe('system');
        expect(parseSystemLine('* Not connected.')).toEqual({ channel: 'system', text: 'Not connected.' });
    });

    it('formats lines for the chat log', () => {
        expect(formatChatLine({ channel: 'trade', from: 'BRAM', text: 'wts' })).toBe('[TRADE] BRAM: wts');
        expect(formatChatLine({ channel: 'say', from: 'BRAM', text: 'hi' })).toBe('BRAM: hi');
        expect(formatChatLine({ channel: 'whisper', prefix: 'To', from: 'BRAM', text: 'psst' })).toBe('[W] To BRAM: psst');
        expect(formatChatLine({ channel: 'system', prefix: '*', text: 'Saved.' })).toBe('Saved.');
    });

    it('finds whisper targets with spaces in their names', () => {
        const names = [ 'SIR BRAM', 'CORA', 'SIRIUS' ];
        expect(resolveWhisperTarget([ 'Sir', 'Bram', 'hello', 'there' ], names)).toEqual({ to: 'SIR BRAM', text: 'hello there' });
        expect(resolveWhisperTarget([ 'cora', 'hi' ], names)).toEqual({ to: 'CORA', text: 'hi' });
        expect(resolveWhisperTarget([ 'cor', 'hi' ], names)).toEqual({ to: 'CORA', text: 'hi' });
        expect(resolveWhisperTarget([ 'sir', 'hi' ], names)).toEqual({ to: 'SIR', text: 'hi' });
        expect(resolveWhisperTarget([ 'zed', 'hi' ], names)).toEqual({ to: 'ZED', text: 'hi' });
        expect(resolveWhisperTarget([], names)).toBeUndefined();
    });

    it('lets a few lines through each window and says how long to wait', () => {
        const gate = new FloodGate(2, 10_000);
        expect(gate.allow('a', 0)).toBe(true);
        expect(gate.allow('a', 1000)).toBe(true);
        expect(gate.allow('a', 2000)).toBe(false);
        expect(gate.wait('a', 2000)).toBe(8);
        expect(gate.allow('b', 2000)).toBe(true);
        expect(gate.allow('a', 10_500)).toBe(true);
    });
});
