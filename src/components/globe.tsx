import { geoDistance, geoGraticule, geoOrthographic, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import landData from '@/data/world-land.json';

/** A place that glows on the globe. `strength` runs from 0 (faint) to 1 (full glow). */
export type GlobePoint = { id: string; coord: [lon: number, lat: number]; strength: number };

const land = landData as unknown as GeoPermissibleObjects;
const graticule = geoGraticule().step([30, 30])();

/** Degrees per second of idle spin. */
const SPIN = 4;
/** Tilt towards the southern hemisphere so Cape Town sits well in view. */
const TILT = 24;
/** Seconds to wait after a drag before the idle spin resumes. */
const RESUME_AFTER = 2.5;
/** Redraw at ~30 fps: smooth enough for a slow spin, light on the battery. */
const FRAME_MS = 33;
/** One pulse every 2.4 s. */
const PULSE_MS = 2400;

/**
 * Monochrome world globe drawn with SVG. Spins slowly on its own, can be
 * dragged sideways to turn it, and pulses a soft white glow at each point.
 * The animation only runs while the screen is in focus.
 */
export function Globe({ size, points, start }: { size: number; points: GlobePoint[]; start: [lon: number, lat: number] }) {
  const [lambda, setLambda] = useState(-start[0]);
  const [now, setNow] = useState(0);
  const touchStart = useRef({ x: 0, y: 0 });
  const lastX = useRef(0);
  const dragging = useRef(false);
  const resumeAt = useRef(0);

  const r = (size / 2) * 0.84;
  const c = size / 2;
  const degPerPx = 180 / (Math.PI * r);

  const endDrag = () => {
    dragging.current = false;
    resumeAt.current = Date.now() + RESUME_AFTER * 1000;
  };

  useFocusEffect(
    useCallback(() => {
      let raf = 0;
      let last = 0;
      const step = () => {
        raf = requestAnimationFrame(step);
        const t = Date.now();
        if (!last) last = t;
        const dt = t - last;
        if (dt < FRAME_MS) return;
        last = t;
        setNow(t);
        if (!dragging.current && t > resumeAt.current) setLambda((l) => l + (SPIN * dt) / 1000);
      };
      raf = requestAnimationFrame(step);
      return () => cancelAnimationFrame(raf);
    }, []),
  );

  const projection = geoOrthographic()
    .scale(r)
    .translate([c, c])
    .clipAngle(90)
    .precision(2)
    .rotate([lambda, TILT]);
  const path = geoPath(projection).digits(1);
  const centre: [number, number] = [-lambda, -TILT];
  const phase = (now % PULSE_MS) / PULSE_MS;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Globe showing where your momentum is building"
      style={{ width: size, height: size }}
      onTouchStart={(e) => {
        touchStart.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
      }}
      // Only claim sideways drags so vertical scrolling still works over the globe.
      onMoveShouldSetResponder={(e) => {
        const dx = e.nativeEvent.pageX - touchStart.current.x;
        const dy = e.nativeEvent.pageY - touchStart.current.y;
        return Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.2;
      }}
      onResponderGrant={(e) => {
        dragging.current = true;
        lastX.current = e.nativeEvent.pageX;
      }}
      onResponderMove={(e) => {
        const step = e.nativeEvent.pageX - lastX.current;
        lastX.current = e.nativeEvent.pageX;
        setLambda((l) => l + step * degPerPx);
      }}
      onResponderTerminationRequest={() => false}
      onResponderRelease={endDrag}
      onResponderTerminate={endDrag}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="atmosphere" cx="50%" cy="50%" r="50%">
            <Stop offset="0.84" stopColor="#FFFFFF" stopOpacity="0" />
            <Stop offset="0.88" stopColor="#FFFFFF" stopOpacity="0.10" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="sphere" cx="38%" cy="30%" r="75%">
            <Stop offset="0" stopColor="#1E1E1E" />
            <Stop offset="1" stopColor="#050505" />
          </RadialGradient>
          <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.55" />
            <Stop offset="0.4" stopColor="#FFFFFF" stopOpacity="0.16" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <Circle cx={c} cy={c} r={size / 2} fill="url(#atmosphere)" />
        <Circle cx={c} cy={c} r={r} fill="url(#sphere)" stroke="rgba(255,255,255,0.22)" strokeWidth={0.75} />
        <Path d={path(graticule) ?? ''} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={0.5} />
        <Path d={path(land) ?? ''} fill="#242424" stroke="rgba(255,255,255,0.3)" strokeWidth={0.5} />

        {points.map((p) => {
          const away = geoDistance(p.coord, centre);
          const xy = projection(p.coord);
          if (!xy || away > Math.PI / 2 - 0.04) return null;
          // Fade points as they turn towards the edge of the globe.
          const edge = Math.min(1, (Math.PI / 2 - away) / 0.5);
          const halo = 10 + 22 * p.strength;
          return (
            <GlowPoint key={p.id} x={xy[0]} y={xy[1]} halo={halo} edge={edge} phase={phase} strength={p.strength} />
          );
        })}
      </Svg>
    </View>
  );
}

/** Halo, expanding pulse ring and bright core for one glowing point. */
function GlowPoint({ x, y, halo, edge, phase, strength }: { x: number; y: number; halo: number; edge: number; phase: number; strength: number }) {
  return (
    <>
      <Circle cx={x} cy={y} r={halo} fill="url(#glow)" opacity={edge} />
      <Circle cx={x} cy={y} r={4 + phase * halo} fill="none" stroke="#FFFFFF" strokeWidth={1} strokeOpacity={(1 - phase) * 0.6 * strength * edge} />
      <Circle cx={x} cy={y} r={3.2} fill="#FFFFFF" opacity={edge} />
    </>
  );
}
