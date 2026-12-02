import { useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { useSplashDone } from '../lib/splashGate';

/**
 * A number that rises from 0 to 1 the first time `ready` is true and the splash is over, and stays at 1 afterwards.
 * Used to fill bars and rings from empty when the Home screen first shows its numbers.
 */
export function useRiseOnOpen(ready: boolean, duration = 900, delay = 150): number {
  const [rise, setRise] = useState(0);
  const splashDone = useSplashDone();
  const go = ready && splashDone;
  useEffect(() => {
    if (!go) return undefined;
    const value = new Animated.Value(0);
    const id = value.addListener(({ value: current }) => setRise(current));
    const animation = Animated.timing(value, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => {
      animation.stop();
      value.removeListener(id);
    };
  }, [go, duration, delay]);
  return rise;
}
