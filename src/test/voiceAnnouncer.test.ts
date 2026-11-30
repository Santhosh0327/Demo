import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  NUMBER_WORDS,
  getSpokenNumberWord,
  formatNumbersForVoiceAnnouncement,
  estimateAnnouncementDurationSeconds,
  estimateMissAnnouncementDurationSeconds,
  isSpeechSynthesisSupported,
  stopVoiceAnnouncement,
  speakPredictionNumbers,
  speakMissPredictionNumbers,
} from '../utils/voiceAnnouncer';

describe('Voice Announcer for Roulette Predictions (voiceAnnouncer.ts)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    stopVoiceAnnouncement();
  });

  describe('Spelling & Pronunciation of Roulette Pockets', () => {
    it('accurately maps all 37 European pockets (0-36) and 00 to spelled-out English words', () => {
      expect(getSpokenNumberWord('0')).toBe('Zero');
      expect(getSpokenNumberWord('00')).toBe('Double Zero');
      expect(getSpokenNumberWord('1')).toBe('One');
      expect(getSpokenNumberWord('5')).toBe('Five');
      expect(getSpokenNumberWord('10')).toBe('Ten');
      expect(getSpokenNumberWord('11')).toBe('Eleven');
      expect(getSpokenNumberWord('12')).toBe('Twelve');
      expect(getSpokenNumberWord('13')).toBe('Thirteen');
      expect(getSpokenNumberWord('17')).toBe('Seventeen');
      expect(getSpokenNumberWord('20')).toBe('Twenty');
      expect(getSpokenNumberWord('21')).toBe('Twenty-One');
      expect(getSpokenNumberWord('23')).toBe('Twenty-Three');
      expect(getSpokenNumberWord('24')).toBe('Twenty-Four');
      expect(getSpokenNumberWord('27')).toBe('Twenty-Seven');
      expect(getSpokenNumberWord('30')).toBe('Thirty');
      expect(getSpokenNumberWord('31')).toBe('Thirty-One');
      expect(getSpokenNumberWord('33')).toBe('Thirty-Three');
      expect(getSpokenNumberWord('34')).toBe('Thirty-Four');
      expect(getSpokenNumberWord('36')).toBe('Thirty-Six');
    });

    it('formats 18 numbers into clear comma-separated spelled words for speech synthesis', () => {
      const numbers18 = [
        '1', '5', '6', '8', '9', '10', '11', '13', '16', '17', '23', '24', '27', '30', '31', '33', '34', '36'
      ];
      const formatted = formatNumbersForVoiceAnnouncement(numbers18);

      expect(formatted).toBe(
        'One, Five, Six, Eight, Nine, Ten, Eleven, Thirteen, Sixteen, Seventeen, Twenty-Three, Twenty-Four, Twenty-Seven, Thirty, Thirty-One, Thirty-Three, Thirty-Four, Thirty-Six'
      );

      // Verify that every single number is represented by its spelled word
      numbers18.forEach((num) => {
        const word = NUMBER_WORDS[num];
        expect(formatted).toContain(word);
      });
    });

    it('handles whitespace or non-standard inputs cleanly', () => {
      expect(getSpokenNumberWord(' 7 ')).toBe('Seven');
      expect(getSpokenNumberWord('99')).toBe('99'); // Fallback for unknown
    });
  });

  describe('Timing & 9-Second Cadence Calibration (Hit Numbers)', () => {
    it('estimates 18 numbers will complete within 9 seconds at calibrated rate 1.45', () => {
      const duration18 = estimateAnnouncementDurationSeconds(18, 1.45);
      expect(duration18).toBeLessThanOrEqual(9.0);
      expect(duration18).toBeGreaterThanOrEqual(6.5);
    });

    it('returns 0 for empty or invalid count', () => {
      expect(estimateAnnouncementDurationSeconds(0)).toBe(0);
      expect(estimateAnnouncementDurationSeconds(-5)).toBe(0);
    });
  });

  describe('Timing & 5-Second Cadence Calibration (Miss Numbers)', () => {
    it('estimates 18 likely miss numbers will complete within 5 seconds at calibrated rate 2.1', () => {
      const duration18 = estimateMissAnnouncementDurationSeconds(18, 2.1);
      expect(duration18).toBeLessThanOrEqual(5.0);
      expect(duration18).toBeGreaterThanOrEqual(3.0);
    });

    it('returns 0 for empty or invalid count', () => {
      expect(estimateMissAnnouncementDurationSeconds(0)).toBe(0);
      expect(estimateMissAnnouncementDurationSeconds(-5)).toBe(0);
    });
  });

  describe('Speech Synthesis Lifecycle & reactive triggers', () => {
    it('gracefully returns false when SpeechSynthesis is unsupported', () => {
      const original = window.speechSynthesis;
      // @ts-ignore
      delete window.speechSynthesis;

      expect(isSpeechSynthesisSupported()).toBe(false);
      expect(speakPredictionNumbers(['1', '2'])).toBe(false);
      expect(speakMissPredictionNumbers(['1', '2'])).toBe(false);

      // Restore
      window.speechSynthesis = original;
    });

    it('cancels previous speech and speaks new 18 numbers with rate=1.45 and volume=1.0', () => {
      let cancelled = false;
      let spokenUtterance: any = null;

      const mockCancel = vi.fn(() => {
        cancelled = true;
      });
      const mockSpeak = vi.fn((utt) => {
        spokenUtterance = utt;
      });
      const mockGetVoices = vi.fn(() => [
        { name: 'Google US English', lang: 'en-US' } as SpeechSynthesisVoice,
      ]);

      window.speechSynthesis = {
        cancel: mockCancel,
        speak: mockSpeak,
        getVoices: mockGetVoices,
        speaking: false,
        paused: false,
        pending: false,
        onvoiceschanged: null,
      } as any;

      class MockSpeechSynthesisUtterance {
        text: string;
        rate: number = 1;
        volume: number = 1;
        pitch: number = 1;
        voice: any = null;
        lang: string = '';
        onstart: any = null;
        onend: any = null;
        onerror: any = null;
        constructor(text: string) {
          this.text = text;
        }
      }
      (global as any).SpeechSynthesisUtterance = MockSpeechSynthesisUtterance;

      const numbers18 = [
        '1', '5', '6', '8', '9', '10', '11', '13', '16', '17', '23', '24', '27', '30', '31', '33', '34', '36'
      ];

      const onStart = vi.fn();
      const onEnd = vi.fn();

      const success = speakPredictionNumbers(numbers18, { onStart, onEnd });

      expect(success).toBe(true);
      expect(mockCancel).toHaveBeenCalled();
      expect(mockSpeak).toHaveBeenCalled();
      expect(spokenUtterance).not.toBeNull();
      expect(spokenUtterance.rate).toBe(1.45);
      expect(spokenUtterance.volume).toBe(1.0);
      expect(spokenUtterance.voice?.name).toBe('Google US English');
      expect(spokenUtterance.text).toContain('Twenty-Three');

      spokenUtterance.onstart();
      expect(onStart).toHaveBeenCalled();

      spokenUtterance.onend();
      expect(onEnd).toHaveBeenCalled();
    });

    it('cancels previous speech and speaks 18 miss numbers with rate=2.1 (<= 5s) and space separation', () => {
      let spokenUtterance: any = null;

      const mockCancel = vi.fn();
      const mockSpeak = vi.fn((utt) => {
        spokenUtterance = utt;
      });

      window.speechSynthesis = {
        cancel: mockCancel,
        speak: mockSpeak,
        getVoices: vi.fn(() => [{ name: 'Google US English', lang: 'en-US' } as any]),
        speaking: false,
        paused: false,
        pending: false,
        onvoiceschanged: null,
      } as any;

      const missNumbers18 = [
        '2', '3', '4', '6', '7', '9', '12', '14', '15', '18', '20', '22', '25', '26', '28', '29', '32', '35'
      ];

      const onStart = vi.fn();
      const onEnd = vi.fn();

      const success = speakMissPredictionNumbers(missNumbers18, { onStart, onEnd });

      expect(success).toBe(true);
      expect(mockCancel).toHaveBeenCalled();
      expect(mockSpeak).toHaveBeenCalled();
      expect(spokenUtterance.rate).toBe(2.1); // High speed <= 5s
      expect(spokenUtterance.volume).toBe(1.0);
      expect(spokenUtterance.text).not.toContain(','); // Space separated, no pauses
      expect(spokenUtterance.text).toContain('Two Three Four Six Seven');
    });

    it('returns false for empty numbers array', () => {
      const mockCancel = vi.fn();
      const mockSpeak = vi.fn();
      window.speechSynthesis = {
        cancel: mockCancel,
        speak: mockSpeak,
        getVoices: vi.fn(() => []),
      } as any;

      expect(speakPredictionNumbers([])).toBe(false);
      expect(speakMissPredictionNumbers([])).toBe(false);
      expect(mockSpeak).not.toHaveBeenCalled();
    });
  });
});
