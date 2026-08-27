/**
 * The rule the whole feature turns on: what the desktop sends when the
 * operator moves to another line, versus when something else opens.
 *
 * The website is released separately and cannot be changed to suit the
 * desktop, so these assertions are about matching what `sttm-web` reads. Each
 * one names the file and the test in the web app that depends on it.
 */

const protocol = require('../../www/main/common/sync/protocol');

describe('a message that moves to another line', () => {
  const move = protocol.moveToVerse({ type: protocol.SHABAD, id: 1234, verseId: 5678 });

  it('sets verseChange, which is what makes the phone move its highlight', () => {
    // WebController/Pankti.js: `data['verseChange'] && ...`
    expect(move.verseChange).toBe(true);
  });

  it('leaves out homeId, which the phone treats as a second veto', () => {
    // WebController/Pankti.js: `!data.homeId && this.setState({ highlightId: ... })`
    // Present and truthy would stop the highlight moving even with verseChange.
    expect(move.homeId).toBeUndefined();
    expect(Object.keys(move)).not.toContain('homeId');
  });

  it('carries the line to highlight and the Shabad it belongs to', () => {
    expect(move.highlight).toBe(5678);
    expect(move.id).toBe(1234);
  });

  it('is addressed from the desktop, so the desktop ignores its own echo', () => {
    expect(move.host).toBe('sttm-desktop');
    expect(protocol.isFromElsewhere(move)).toBe(false);
  });

  it('works the same way for a Bani and for a ceremony', () => {
    [protocol.BANI, protocol.CEREMONY].forEach((type) => {
      const message = protocol.moveToVerse({ type, id: 7, verseId: 99 });
      expect(message.type).toBe(type);
      expect(message.verseChange).toBe(true);
      expect(Object.keys(message)).not.toContain('homeId');
    });
  });
});

describe('a message that opens something new', () => {
  const shabad = protocol.openShabad({ shabadId: 1234, verseId: 5678, homeVerseId: 5678 });

  it('clears verseChange, so the phone replaces what it is showing', () => {
    // WebController/index.js: `!data.verseChange && ...` then
    // `setState({ searchData: data, shabadData: null })`.
    expect(shabad.verseChange).toBe(false);
  });

  it('carries homeId, which is how the phone marks the home line', () => {
    expect(shabad.homeId).toBe(5678);
  });

  it('tells the phone which verses a Bani includes', () => {
    // Without it the phone falls back to `extralong` and the two ends
    // disagree about which lines exist.
    const bani = protocol.openBani({ baniId: 9, verseId: 11, baniLength: 'medium' });
    expect(bani.baniLength).toBe('medium');
    expect(bani.verseChange).toBe(false);
  });

  it('keeps the deprecated shabadid alias older web releases read', () => {
    expect(shabad.shabadid).toBe(shabad.id);
  });
});

describe('the reply to a phone asking for control', () => {
  it('says yes plainly, which is what shows the phone the controls', () => {
    // WebController/index.js branches on `data['success']` alone.
    const granted = protocol.controlResponse({ granted: true, fontSizes: { gurbani: 40 } });
    expect(granted.success).toBe(true);
    expect(granted.settings.fontSizes).toEqual({ gurbani: 40 });
  });

  it('says no plainly, which is what returns the phone to its prompt', () => {
    expect(protocol.controlResponse({ granted: false }).success).toBe(false);
  });
});

describe('deciding whether a message came from elsewhere', () => {
  it('accepts one from the phone', () => {
    expect(protocol.isFromElsewhere({ host: 'sttm-web' })).toBe(true);
  });

  it('rejects this desktop, and anything empty', () => {
    expect(protocol.isFromElsewhere({ host: 'sttm-desktop' })).toBe(false);
    expect(protocol.isFromElsewhere(null)).toBe(false);
    expect(protocol.isFromElsewhere(undefined)).toBe(false);
  });
});
