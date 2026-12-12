import React, { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface NetraLogoProps {
  size?: number;
}

export function NetraLogo({ size = 56 }: NetraLogoProps) {
  const pulse = useRef(new Animated.Value(0)).current;
  const scan = useRef(new Animated.Value(0)).current;
  const blink = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const pulseAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 2200,
          easing: Easing.out(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.delay(400),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 0,
          useNativeDriver: false,
        }),
      ])
    );

    const scanAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(scan, {
          toValue: -2.6,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scan, {
          toValue: 2.6,
          duration: 1600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scan, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.delay(1400),
      ])
    );

    const blinkAnim = Animated.loop(
      Animated.sequence([
        Animated.delay(4400),
        Animated.timing(blink, {
          toValue: 0.14,
          duration: 110,
          useNativeDriver: true,
        }),
        Animated.timing(blink, {
          toValue: 1,
          duration: 140,
          useNativeDriver: true,
        }),
      ])
    );

    pulseAnim.start();
    scanAnim.start();
    blinkAnim.start();

    return () => {
      pulseAnim.stop();
      scanAnim.stop();
      blinkAnim.stop();
    };
  }, [blink, pulse, scan]);

  const pulseRadius = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [10.5, 16.2],
  });
  const pulseOpacity = pulse.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.75, 0.25, 0],
  });

  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.25, overflow: "hidden" }}>
      <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        <Defs>
          <LinearGradient id="netraGrad" x1="6" y1="12" x2="58" y2="52" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor="#0b8bd6" />
            <Stop offset="55%" stopColor="#04538f" />
            <Stop offset="100%" stopColor="#33c979" />
          </LinearGradient>
          <RadialGradient id="irisGrad" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#0fedf7" />
            <Stop offset="60%" stopColor="#0b8bd6" />
            <Stop offset="100%" stopColor="#08163c" />
          </RadialGradient>
        </Defs>
        <Rect x="2" y="2" width="60" height="60" rx="16" fill="#08163c" />
        <Path
          d="M9 32C15 21 23 16 32 16C41 16 49 21 55 32C49 43 41 48 32 48C23 48 15 43 9 32Z"
          stroke="url(#netraGrad)"
          strokeWidth="3.2"
          strokeLinejoin="round"
          fill="#0b1d3a"
        />
        <AnimatedCircle
          cx="32"
          cy="32"
          r={pulseRadius}
          stroke="#0fedf7"
          strokeWidth="1.4"
          opacity={pulseOpacity}
        />
        <Path
          d="M19 20.5L22 23.5M45 20.5L42 23.5"
          stroke="#33c979"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity={0.7}
        />
      </Svg>
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          inset: 0,
          transform: [{ scaleY: blink }, { translateX: scan }],
        }}
      >
        <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <Defs>
            <RadialGradient id="irisInnerGrad" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#0fedf7" />
              <Stop offset="60%" stopColor="#0b8bd6" />
              <Stop offset="100%" stopColor="#08163c" />
            </RadialGradient>
          </Defs>
          <Circle cx="32" cy="32" r="10.5" fill="url(#irisInnerGrad)" stroke="#33c979" strokeWidth="1.8" />
          <Circle cx="32" cy="32" r="4.5" fill="#05080f" />
          <Circle cx="35.2" cy="28.8" r="2.1" fill="#ffffff" fillOpacity={0.92} />
        </Svg>
      </Animated.View>
    </View>
  );
}
