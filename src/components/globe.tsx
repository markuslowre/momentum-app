import { geoDistance, geoGraticule, geoOrthographic, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { nativeDriver } from '@/components/motion';
import landData from '@/data/world-land.json';

/** A place that glows on the globe. `strength` runs from 0 (faint) to 1 (full glow). */
export type GlobePoint = { id: string; coord: [lon: number, lat: number]; strength: number };

const land = landData as unknown as GeoPermissibleObjects;
const graticule = geoGraticule().step([30, 30])();

/** Degrees per second of idle spin. */
const SPIN = 4;
/** Home tilt: towards the southern hemisphere so Cape Town sits well in view. */
const TILT = 24;
/** How far you can tilt before the globe starts resisting (degrees). */
const TILT_LIMIT = 70;
/** Seconds to wait after you let go before the idle spin and home tilt return. */
const RESUME_AFTER = 2.2;
/** Fling friction, like iOS scroll deceleration: speed keeps 99.8% of itself per ms. */
const FRICTION = 0.998;
/** Below this speed (degrees per second) a fling has finished. */
const REST = 2;
/** Frame budget: 60 fps while your finger or a fling is moving it, 30 fps while it idles. */
const ACTIVE_MS = 16;
const IDLE_MS = 33;
/** One pulse every 2.4 s. */
const PULSE_MS = 2400;

type Sample = { t: number; x: number; y: number };

/**
 * Monochrome world globe drawn with SVG.
 *
 * Feel, in order of what your finger notices:
 *  - Touch catches it: any spin or fling stops the moment you touch.
 *  - Drag in any direction: sideways turns the world, up and down tilts it.
 *  - Let go mid-swipe and it carries on with your speed, slowing like a real globe.
 *  - Tilt past the poles and it resists, then springs back.
 *  - Leave it alone and it eases back to its home tilt and spins slowly again.
 *
 * `onGrab` tells the parent when a finger is on the globe, so the parent can
 * pause page scrolling while you spin. Animation only runs while in focus.
 */
export function Globe({ size, points, start, onGrab }: { size: number; points: GlobePoint[]; start: [lon: number, lat: number]; onGrab?: (held: boolean) => void }) {
  // The physics lives in refs (no re-render per touch); each frame copies it into `view` to draw.
  const [view, setView] = useState({ lambda: -start[0], phi: TILT, now: 0 });
  const rot = useRef({ lambda: -start[0], phi: TILT });
  const vel = useRef({ lambda: 0, phi: 0 }); // degrees per second
  const held = useRef(false);
  const last = useRef<Sample>({ t: 0, x: 0, y: 0 });
  const samples = useRef<Sample[]>([]);
  const resumeAt = useRef(0);
  const [press] = useState(() => new Animated.Value(1));
  // Kept in a ref so a new callback from the parent never restarts the animation loop.
  const grabbed = useRef(onGrab);
  useEffect(() => {
    grabbed.current = onGrab;
  }, [onGrab]);

  const r = (size / 2) * 0.84;
  const c = size / 2;
  const degPerPx = 180 / (Math.PI * r);

  const grip = (on: boolean) => {
    Animated.spring(press, { toValue: on ? 0.985 : 1, speed: 40, bounciness: on ? 0 : 6, useNativeDriver: nativeDriver }).start();
    grabbed.current?.(on);
  };

  const sample = (e: GestureResponderEvent): Sample => ({ t: e.nativeEvent.timestamp, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });

  const grab = (e: GestureResponderEvent) => {
    held.current = true;
    vel.current = { lambda: 0, phi: 0 };
    last.current = sample(e);
    samples.current = [last.current];
    grip(true);
  };

  const move = (e: GestureResponderEvent) => {
    const s = sample(e);
    const dx = s.x - last.current.x;
    const dy = s.y - last.current.y;
    last.current = s;
    samples.current.push(s);
    if (samples.current.length > 8) samples.current.shift();
    rot.current.lambda += dx * degPerPx;
    // Past the limit each pixel moves it less and less: a soft wall, not a hard stop.
    const over = Math.max(0, Math.abs(rot.current.phi) - TILT_LIMIT);
    rot.current.phi -= dy * degPerPx * (over > 0 && Math.sign(-dy) === Math.sign(rot.current.phi) ? 1 / (1 + over / 6) : 1);
  };

  const release = () => {
    if (!held.current) return;
    held.current = false;
    // Speed over the last ~100 ms of the swipe, so a flick carries and a careful stop doesn't.
    const end = samples.current[samples.current.length - 1];
    const from = samples.current.find((s) => end.t - s.t <= 100) ?? end;
    const dt = Math.max(1, end.t - from.t) / 1000;
    vel.current = {
      lambda: ((end.x - from.x) / dt) * degPerPx,
      phi: (-(end.y - from.y) / dt) * degPerPx,
    };
    resumeAt.current = Date.now() + RESUME_AFTER * 1000;
    grip(false);
  };

  useFocusEffect(
    useCallback(() => {
      let raf = 0;
      let prev = 0;
      const step = () => {
        raf = requestAnimationFrame(step);
        const t = Date.now();
        if (!prev) prev = t;
        const v = vel.current;
        const flinging = Math.abs(v.lambda) > REST || Math.abs(v.phi) > REST;
        const tilt = rot.current.phi;
        const returning = !held.current && (Math.abs(tilt) > TILT_LIMIT || (t > resumeAt.current && Math.abs(tilt - TILT) > 0.1));
        const active = held.current || flinging || returning;
        const dtMs = t - prev;
        if (dtMs < (active ? ACTIVE_MS : IDLE_MS)) return;
        prev = t;
        const dt = Math.min(dtMs, 64) / 1000;

        if (!held.current) {
          if (flinging) {
            rot.current.lambda += v.lambda * dt;
            rot.current.phi += v.phi * dt;
            const keep = Math.pow(FRICTION, dt * 1000);
            v.lambda *= keep;
            v.phi *= keep;
          } else {
            v.lambda = 0;
            v.phi = 0;
          }
          const p = rot.current.phi;
          if (Math.abs(p) > TILT_LIMIT) {
            // Spring back from beyond the pole, killing any tilt speed pushing further out.
            if (Math.sign(v.phi) === Math.sign(p)) v.phi *= 0.6;
            rot.current.phi += (Math.sign(p) * TILT_LIMIT - p) * Math.min(1, dt * 10);
          } else if (t > resumeAt.current && !flinging) {
            // Ease home: Cape Town's tilt, then the slow idle spin.
            rot.current.phi += (TILT - p) * Math.min(1, dt * 1.8);
            rot.current.lambda += SPIN * dt;
          }
        }
        setView({ lambda: rot.current.lambda, phi: rot.current.phi, now: t });
      };
      raf = requestAnimationFrame(step);
      return () => {
        cancelAnimationFrame(raf);
        held.current = false;
        grabbed.current?.(false);
      };
    }, []),
  );

  const { lambda, phi, now } = view;
  const projection = geoOrthographic().scale(r).translate([c, c]).clipAngle(90).precision(2).rotate([lambda, phi]);
  const path = geoPath(projection).digits(1);
  const centre: [number, number] = [-lambda, -phi];
  const phase = (now % PULSE_MS) / PULSE_MS;

  return (
    <Animated.View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Globe showing where your momentum is building. Drag in any direction to spin it."
      style={{ width: size, height: size, transform: [{ scale: press }] }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={grab}
      onResponderMove={move}
      onResponderTerminationRequest={() => false}
      onResponderRelease={release}
      onResponderTerminate={release}>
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
          return <GlowPoint key={p.id} x={xy[0]} y={xy[1]} halo={halo} edge={edge} phase={phase} strength={p.strength} />;
        })}
      </Svg>
    </Animated.View>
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
