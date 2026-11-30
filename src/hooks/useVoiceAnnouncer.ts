import { useState, useEffect, useCallback, useRef } from 'react';
import {
  speakPredictionNumbers,
  speakMissPredictionNumbers,
  stopVoiceAnnouncement,
  isSpeechSynthesisSupported,
  VoiceAnnouncementOptions,
} from '../utils/voiceAnnouncer';

const STORAGE_KEY = 'roulette_voice_announcer_enabled';

export interface UseVoiceAnnouncerReturn {
  isVoiceEnabled: boolean;
  isSpeaking: boolean;
  isSpeakingMiss: boolean;
  isSupported: boolean;
  toggleVoice: () => void;
  setVoiceEnabled: (enabled: boolean) => void;
  speakNumbers: (numbers: string[], options?: VoiceAnnouncementOptions) => boolean;
  speakMissNumbers: (numbers: string[], options?: VoiceAnnouncementOptions) => boolean;
  stopVoice: () => void;
}

/**
 * Custom hook to manage voice announcements for prediction numbers and likely miss numbers.
 *
 * Persists user preference (default: enabled).
 * Tracks active speech state for both hit and miss announcements.
 * Gracefully cleans up on unmount.
 */
export function useVoiceAnnouncer(): UseVoiceAnnouncerReturn {
  const [isVoiceEnabled, setIsVoiceEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved !== null ? saved === 'true' : true; // Default ON as requested
    } catch {
      return true;
    }
  });

  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isSpeakingMiss, setIsSpeakingMiss] = useState<boolean>(false);
  const isSupported = isSpeechSynthesisSupported();
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopVoiceAnnouncement();
    };
  }, []);

  const setVoiceEnabled = useCallback((enabled: boolean) => {
    setIsVoiceEnabledState(enabled);
    try {
      localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch {
      // Ignored
    }
    if (!enabled) {
      stopVoiceAnnouncement();
      setIsSpeaking(false);
      setIsSpeakingMiss(false);
    }
  }, []);

  const toggleVoice = useCallback(() => {
    setVoiceEnabled(!isVoiceEnabled);
  }, [isVoiceEnabled, setVoiceEnabled]);

  const stopVoice = useCallback(() => {
    stopVoiceAnnouncement();
    if (mountedRef.current) {
      setIsSpeaking(false);
      setIsSpeakingMiss(false);
    }
  }, []);

  const speakNumbers = useCallback(
    (numbers: string[], options?: VoiceAnnouncementOptions): boolean => {
      if (!isSupported || numbers.length === 0) return false;

      setIsSpeakingMiss(false);
      return speakPredictionNumbers(numbers, {
        ...options,
        onStart: () => {
          if (mountedRef.current) setIsSpeaking(true);
          options?.onStart?.();
        },
        onEnd: () => {
          if (mountedRef.current) setIsSpeaking(false);
          options?.onEnd?.();
        },
        onError: (err) => {
          if (mountedRef.current) setIsSpeaking(false);
          options?.onError?.(err);
        },
      });
    },
    [isSupported]
  );

  const speakMissNumbers = useCallback(
    (numbers: string[], options?: VoiceAnnouncementOptions): boolean => {
      if (!isSupported || numbers.length === 0) return false;

      setIsSpeaking(false);
      return speakMissPredictionNumbers(numbers, {
        ...options,
        onStart: () => {
          if (mountedRef.current) setIsSpeakingMiss(true);
          options?.onStart?.();
        },
        onEnd: () => {
          if (mountedRef.current) setIsSpeakingMiss(false);
          options?.onEnd?.();
        },
        onError: (err) => {
          if (mountedRef.current) setIsSpeakingMiss(false);
          options?.onError?.(err);
        },
      });
    },
    [isSupported]
  );

  return {
    isVoiceEnabled,
    isSpeaking,
    isSpeakingMiss,
    isSupported,
    toggleVoice,
    setVoiceEnabled,
    speakNumbers,
    speakMissNumbers,
    stopVoice,
  };
}
