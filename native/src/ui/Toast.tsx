import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { Text } from './Text';
import { colors, contentMaxWidth, motion, radii, spacing } from './tokens';

export type ToastTone = 'neutral' | 'ok' | 'err';
export type ToastOptions = { tone?: ToastTone; ms?: number };
type ToastState = { id: number; message: string; tone: ToastTone };

/** Mismo criterio que `toast()` de la web (REQ-382): dura según lo que hay que leer. */
export function toastDuration(message: string, ms?: number): number {
  if (ms && ms > 0) return ms;
  return Math.max(2200, Math.min(6500, 900 + message.length * 50));
}

type ToastApi = { show: (message: string, options?: ToastOptions) => void; hide: () => void };
const ToastContext = createContext<ToastApi | null>(null);

/** Aviso breve tras una acción. Requiere `ToastProvider` (incluido en `UIProvider`). */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast necesita ToastProvider');
  return api;
}

type ToastProviderProps = {
  children: ReactNode;
  /** Distancia extra al borde inferior (p. ej. la altura de la barra de pestañas). */
  bottomOffset?: number;
};

export function ToastProvider({ children, bottomOffset = 0 }: ToastProviderProps) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reduceMotion = useRef(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((value) => {
        reduceMotion.current = value;
      })
      .catch(() => undefined);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const animate = useCallback(
    (to: number, done?: () => void) => {
      Animated.timing(opacity, {
        toValue: to,
        duration: reduceMotion.current ? motion.instant : motion.base,
        useNativeDriver: true,
      }).start(done);
    },
    [opacity],
  );

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    animate(0, () => setToast(null));
  }, [animate]);

  const show = useCallback(
    (message: string, options: ToastOptions = {}) => {
      const text = String(message ?? '');
      if (timer.current) clearTimeout(timer.current);
      setToast((prev) => ({
        id: (prev?.id ?? 0) + 1,
        message: text,
        tone: options.tone ?? 'neutral',
      }));
      animate(1);
      AccessibilityInfo.announceForAccessibility?.(text);
      timer.current = setTimeout(hide, toastDuration(text, options.ms));
    },
    [animate, hide],
  );

  const api = useMemo(() => ({ show, hide }), [show, hide]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? (
        <View
          pointerEvents="none"
          style={[styles.host, { bottom: insets.bottom + bottomOffset + spacing.sm }]}
        >
          <Animated.View
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
            testID="toast"
            style={[
              styles.toast,
              toast.tone === 'ok' && styles.ok,
              toast.tone === 'err' && styles.err,
              { opacity },
            ]}
          >
            {toast.tone === 'ok' ? <Icon name="check" size={18} color={colors.good} /> : null}
            {toast.tone === 'err' ? <Icon name="alert" size={18} color={colors.badText} /> : null}
            <Text variant="label" style={styles.message}>
              {toast.message}
            </Text>
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: spacing.md, right: spacing.md, alignItems: 'center' },
  toast: {
    maxWidth: Math.min(460, contentMaxWidth),
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface4,
    borderWidth: 1,
    borderColor: colors.border2,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  ok: { borderColor: colors.good },
  err: { borderColor: colors.bad },
  message: { flexShrink: 1, fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
