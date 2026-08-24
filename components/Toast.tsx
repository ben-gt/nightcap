import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { create } from 'zustand';
import { Colors, FontSize, Spacing, BorderRadius, Shadows } from '@/constants/theme';

// ---------------------------------------------------------------------------
// A single app-wide toast for brief success feedback (signed in, signed out…).
// Call `toast.show(...)` from anywhere; <ToastHost /> is mounted once in the
// root layout. Kept deliberately tiny — no queueing, latest message wins.
// ---------------------------------------------------------------------------

export type ToastTone = 'success' | 'info';

interface ToastMessage {
  id: number;
  title: string;
  message?: string;
  tone: ToastTone;
}

interface ToastState {
  current: ToastMessage | null;
  show: (title: string, message?: string, tone?: ToastTone) => void;
  dismiss: () => void;
}

const useToastStore = create<ToastState>((set) => ({
  current: null,
  show: (title, message, tone = 'success') =>
    set({ current: { id: Date.now(), title, message, tone } }),
  dismiss: () => set({ current: null }),
}));

export const toast = {
  show: (title: string, message?: string, tone?: ToastTone) =>
    useToastStore.getState().show(title, message, tone),
  dismiss: () => useToastStore.getState().dismiss(),
};

const AUTO_DISMISS_MS = 4500;

export default function ToastHost() {
  const current = useToastStore((s) => s.current);
  const dismiss = useToastStore((s) => s.dismiss);
  const slide = useRef(new Animated.Value(-120)).current;

  useEffect(() => {
    if (!current) return;
    slide.setValue(-120);
    Animated.spring(slide, { toValue: 0, useNativeDriver: false, friction: 8 }).start();
    const timer = setTimeout(dismiss, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [current, dismiss, slide]);

  if (!current) return null;

  const icon = current.tone === 'success' ? 'checkmark-circle' : 'information-circle';
  const iconColor = current.tone === 'success' ? Colors.success : Colors.accent;

  return (
    <View pointerEvents="box-none" style={styles.layer}>
      <Animated.View
        style={[styles.toast, { transform: [{ translateY: slide }] }]}
        accessibilityLiveRegion="polite"
        testID="app-toast"
      >
        <Ionicons name={icon} size={22} color={iconColor} />
        <View style={styles.textCol}>
          <Text style={styles.title}>{current.title}</Text>
          {current.message ? <Text style={styles.message}>{current.message}</Text> : null}
        </View>
        <Pressable onPress={dismiss} hitSlop={13} accessibilityLabel="Dismiss notification" accessibilityRole="button">
          <Ionicons name="close" size={18} color={Colors.textLo} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    zIndex: 1000,
    elevation: 1000,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.bgElevatedHi,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    maxWidth: 440,
    width: '100%',
    ...Shadows.lg,
  },
  textCol: {
    flex: 1,
  },
  title: {
    color: Colors.textHi,
    fontSize: FontSize.body,
    fontWeight: '700',
  },
  message: {
    color: Colors.textMid,
    fontSize: FontSize.label,
    marginTop: 2,
  },
});
