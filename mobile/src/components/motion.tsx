import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let useInitialValue = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      useInitialValue = false;
      setReduced(value);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (useInitialValue) setReduced(value);
    }).catch(() => undefined);
    return () => {
      useInitialValue = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

export function ScreenEntrance({ reduced, style, children }: PropsWithChildren<{
  reduced: boolean;
  style?: StyleProp<ViewStyle>;
}>) {
  const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduced]);

  return (
    <Animated.View style={[style, {
      opacity: progress,
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
    }]}>
      {children}
    </Animated.View>
  );
}

export function BottomSheet({ open, reduced, onClose, style, children }: PropsWithChildren<{
  open: boolean;
  reduced: boolean;
  onClose: () => void;
  style: StyleProp<ViewStyle>;
}>) {
  const progress = useRef(new Animated.Value(0)).current;
  const [keepMounted, setKeepMounted] = useState(false);

  useEffect(() => {
    if (reduced) {
      progress.setValue(open ? 1 : 0);
      setKeepMounted(false);
      return;
    }
    if (open) setKeepMounted(true);
    const animation = Animated.timing(progress, {
      toValue: open ? 1 : 0, duration: open ? 250 : 180,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !open) setKeepMounted(false);
    });
    return () => animation.stop();
  }, [open, progress, reduced]);

  if (!open && !keepMounted) return null;
  return (
    <View pointerEvents={open ? 'box-none' : 'none'} style={StyleSheet.absoluteFill}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={!open}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: progress }]}>
        <Pressable accessible={false} onPress={onClose} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View accessibilityViewIsModal={open} style={[style, {
        opacity: progress,
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [96, 0] }) }],
      }]}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: '#17254055' },
});
