/**
 * voiceAnnouncer.ts
 *
 * High-performance, loud and clear Web Speech API announcer for Roulette 18-number predictions.
 *
 * Key Capabilities:
 *  1. Loud and clear: Volume set to 1.0 (max), natural English voice.
 *  2. Fast 9-second cadence: Speech rate calibrated to 1.45 so all 18 hit numbers are spoken within 9 seconds.
 *  3. Ultra-fast 5-second cadence: High-speed rate calibrated to 2.1 so 18 likely miss numbers are spoken within 5 seconds.
 *  4. Spelled correctly: All roulette pockets (0, 00, 1-36) mapped to explicit English words ("Zero", "One", ..., "Thirty-Six").
 *  5. Reactive re-announcement: When a new spin is entered, existing speech is immediately cancelled and the new 18 numbers are announced fresh.
 *  6. Browser-safe: Watchdog keep-alive against Chromium speech pauses, safe fallback if SpeechSynthesis is unsupported.
 */

export const NUMBER_WORDS: Record<string, string> = {
  '0': 'Zero',
  '00': 'Double Zero',
  '1': 'One',
  '2': 'Two',
  '3': 'Three',
  '4': 'Four',
  '5': 'Five',
  '6': 'Six',
  '7': 'Seven',
  '8': 'Eight',
  '9': 'Nine',
  '10': 'Ten',
  '11': 'Eleven',
  '12': 'Twelve',
  '13': 'Thirteen',
  '14': 'Fourteen',
  '15': 'Fifteen',
  '16': 'Sixteen',
  '17': 'Seventeen',
  '18': 'Eighteen',
  '19': 'Nineteen',
  '20': 'Twenty',
  '21': 'Twenty-One',
  '22': 'Twenty-Two',
  '23': 'Twenty-Three',
  '24': 'Twenty-Four',
  '25': 'Twenty-Five',
  '26': 'Twenty-Six',
  '27': 'Twenty-Seven',
  '28': 'Twenty-Eight',
  '29': 'Twenty-Nine',
  '30': 'Thirty',
  '31': 'Thirty-One',
  '32': 'Thirty-Two',
  '33': 'Thirty-Three',
  '34': 'Thirty-Four',
  '35': 'Thirty-Five',
  '36': 'Thirty-Six',
};

/**
 * Returns the exact spelled-out English word for any roulette pocket number.
 */
export function getSpokenNumberWord(numStr: string): string {
  const trimmed = String(numStr).trim();
  return NUMBER_WORDS[trimmed] || trimmed;
}

/**
 * Formats an array of numbers into a clear, comma-separated speech string.
 * Commas introduce brief, natural pauses between numbers.
 */
export function formatNumbersForVoiceAnnouncement(numbers: string[]): string {
  return numbers.map(getSpokenNumberWord).join(', ');
}

/**
 * Estimates the spoken duration in seconds for a given count of roulette numbers.
 * At rate 1.45, 18 numbers take approximately 7.5 to 8.5 seconds (under 9 seconds).
 */
export function estimateAnnouncementDurationSeconds(count: number, rate = 1.45): number {
  if (count <= 0) return 0;
  // Average ~2 syllables per roulette number word (e.g. "Twenty-Three" = 3, "One" = 1)
  // At rate 1.45, ~5.8 syllables/sec + 100ms comma pause per number.
  const baseSyllablesPerSec = 4 * rate;
  const wordTime = (count * 2) / baseSyllablesPerSec;
  const pauseTime = (count - 1) * 0.10;
  return Math.round((wordTime + pauseTime) * 10) / 10;
}

/**
 * Estimates duration for rapid miss-numbers speech (continuous space-separated flow).
 * At rate 2.1, 18 numbers complete in approximately 4.5 to 5.0 seconds.
 */
export function estimateMissAnnouncementDurationSeconds(count: number, rate = 2.1): number {
  if (count <= 0) return 0;
  const wordsPerSec = 2.5 * (rate / 1.4);
  return Math.round((count / wordsPerSec) * 10) / 10;
}

export interface VoiceAnnouncementOptions {
  rate?: number; // Speech rate
  volume?: number; // Volume (default: 1.0 for loud and clear)
  pitch?: number; // Pitch (default: 1.0 for natural tone)
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: any) => void;
}

// Keep-alive timer reference to prevent Chromium pause bug
let keepAliveTimer: any = null;
let currentUtterance: any = null;

function clearKeepAlive(): void {
  if (keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

/**
 * Checks whether the Web Speech API is supported in the current browser/environment.
 */
export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Cancels any active or pending speech synthesis immediately.
 */
export function stopVoiceAnnouncement(): void {
  clearKeepAlive();
  currentUtterance = null;
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch (e) {
      // Ignored
    }
  }
}

/**
 * Finds the highest quality English voice available in the browser.
 */
function selectBestEnglishVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSynthesisSupported()) return null;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    // Prefer high-clarity English voices (Natural, Google, US/GB)
    const preferredVoice =
      voices.find(
        (v) =>
          v.lang.startsWith('en') &&
          (v.name.includes('Natural') ||
            v.name.includes('Google') ||
            v.name.includes('David') ||
            v.name.includes('Samantha') ||
            v.name.includes('Zira'))
      ) ||
      voices.find((v) => v.lang.startsWith('en')) ||
      voices[0];

    return preferredVoice || null;
  } catch (e) {
    return null;
  }
}

/**
 * Loudly and clearly speaks the provided roulette prediction numbers within 9 seconds.
 * Immediately cancels any previous speech before starting.
 *
 * @param numbers Array of numbers to announce (e.g. 18 numbers)
 * @param options Voice options (rate, volume, pitch, callbacks)
 * @returns boolean true if speech was queued, false otherwise
 */
export function speakPredictionNumbers(
  numbers: string[],
  options?: VoiceAnnouncementOptions
): boolean {
  if (!isSpeechSynthesisSupported()) {
    console.warn('[VoiceAnnouncer] Speech synthesis is not supported in this environment.');
    return false;
  }

  if (!numbers || numbers.length === 0) {
    return false;
  }

  // 1. Immediately cancel previous speech
  stopVoiceAnnouncement();

  try {
    const spokenText = formatNumbersForVoiceAnnouncement(numbers);
    const utterance = new SpeechSynthesisUtterance(spokenText);

    // 2. Calibrated rate (1.45) so 18 numbers comfortably finish in <9s
    utterance.rate = options?.rate ?? 1.45;

    // 3. Maximum volume (1.0) for loud and clear sound
    utterance.volume = options?.volume ?? 1.0;

    // 4. Natural pitch (1.0)
    utterance.pitch = options?.pitch ?? 1.0;

    // 5. Select English voice
    const bestVoice = selectBestEnglishVoice();
    if (bestVoice) {
      utterance.voice = bestVoice;
      utterance.lang = bestVoice.lang;
    } else {
      utterance.lang = 'en-US';
    }

    currentUtterance = utterance;

    // 6. Setup event listeners
    utterance.onstart = () => {
      clearKeepAlive();
      // Keep-alive watchdog against Chrome pause bug
      keepAliveTimer = setInterval(() => {
        if (typeof window !== 'undefined' && window.speechSynthesis?.speaking) {
          window.speechSynthesis.pause();
          window.speechSynthesis.resume();
        } else {
          clearKeepAlive();
        }
      }, 7000);

      options?.onStart?.();
    };

    utterance.onend = () => {
      clearKeepAlive();
      currentUtterance = null;
      options?.onEnd?.();
    };

    utterance.onerror = (event) => {
      clearKeepAlive();
      currentUtterance = null;
      // 'canceled' or 'interrupted' is expected when user inputs new spin or clicks stop
      if (event.error !== 'canceled' && event.error !== 'interrupted') {
        console.warn('[VoiceAnnouncer] Utterance error:', event.error);
        options?.onError?.(event);
      } else {
        options?.onEnd?.();
      }
    };

    // 7. Dispatch speech synthesis
    window.speechSynthesis.speak(utterance);

    // If voices weren't loaded yet on first page load, ensure voice is assigned once available
    if (typeof window !== 'undefined' && window.speechSynthesis.onvoiceschanged === null) {
      window.speechSynthesis.onvoiceschanged = () => {
        if (!utterance.voice) {
          const v = selectBestEnglishVoice();
          if (v) utterance.voice = v;
        }
      };
    }

    return true;
  } catch (error) {
    console.error('[VoiceAnnouncer] Failed to speak numbers:', error);
    clearKeepAlive();
    currentUtterance = null;
    options?.onError?.(error);
    return false;
  }
}

/**
 * Loudly and clearly speaks the 18 likely miss prediction numbers within 5 seconds.
 * Uses high-speed calibrated rate (2.1) and continuous spacing to finish <= 5s.
 *
 * @param numbers Array of 18 likely miss numbers to announce
 * @param options Voice options
 * @returns boolean true if speech was queued, false otherwise
 */
export function speakMissPredictionNumbers(
  numbers: string[],
  options?: VoiceAnnouncementOptions
): boolean {
  if (!isSpeechSynthesisSupported()) {
    console.warn('[VoiceAnnouncer] Speech synthesis is not supported in this environment.');
    return false;
  }

  if (!numbers || numbers.length === 0) {
    return false;
  }

  // 1. Immediately cancel previous speech
  stopVoiceAnnouncement();

  try {
    // Space separation for continuous high-speed flow without pause delays
    const spokenText = numbers.map(getSpokenNumberWord).join(' ');
    const utterance = new SpeechSynthesisUtterance(spokenText);

    // 2. High-speed rate (2.1) calibrated specifically to finish 18 numbers <= 5 seconds
    utterance.rate = options?.rate ?? 2.1;

    // 3. Maximum volume (1.0) for loud and clear sound
    utterance.volume = options?.volume ?? 1.0;

    // 4. Natural pitch (1.0)
    utterance.pitch = options?.pitch ?? 1.0;

    // 5. Select English voice
    const bestVoice = selectBestEnglishVoice();
    if (bestVoice) {
      utterance.voice = bestVoice;
      utterance.lang = bestVoice.lang;
    } else {
      utterance.lang = 'en-US';
    }

    currentUtterance = utterance;

    // 6. Setup event listeners
    utterance.onstart = () => {
      clearKeepAlive();
      options?.onStart?.();
    };

    utterance.onend = () => {
      clearKeepAlive();
      currentUtterance = null;
      options?.onEnd?.();
    };

    utterance.onerror = (event) => {
      clearKeepAlive();
      currentUtterance = null;
      if (event.error !== 'canceled' && event.error !== 'interrupted') {
        console.warn('[VoiceAnnouncer] Utterance error:', event.error);
        options?.onError?.(event);
      } else {
        options?.onEnd?.();
      }
    };

    // 7. Dispatch speech synthesis
    window.speechSynthesis.speak(utterance);

    if (typeof window !== 'undefined' && window.speechSynthesis.onvoiceschanged === null) {
      window.speechSynthesis.onvoiceschanged = () => {
        if (!utterance.voice) {
          const v = selectBestEnglishVoice();
          if (v) utterance.voice = v;
        }
      };
    }

    return true;
  } catch (error) {
    console.error('[VoiceAnnouncer] Failed to speak miss numbers:', error);
    clearKeepAlive();
    currentUtterance = null;
    options?.onError?.(error);
    return false;
  }
}
