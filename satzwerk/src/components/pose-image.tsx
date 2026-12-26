import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { BONES } from '@/domain/form/pose';
import type { FormImage } from '@/domain/form/report';
import { photoUri } from '@/lib/photo-storage';
import { ACCENT, radius } from '@/theme/colors';

const SHOWN = 0.4;

/** Standbild mit eingezeichneten Körperlinien. Kein Innenabstand am Container, sonst verrutschen die Linien auf Android. */
export function PoseImage({ image, label }: { image: FormImage; label: string }) {
  const { width: w, height: h, points } = image;
  const at = (i: number) => ({ x: points[i * 3] * w, y: points[i * 3 + 1] * h, v: points[i * 3 + 2] });
  const stroke = Math.max(w, h) / 130;
  const joints = [...new Set(BONES.flat())].map((i) => ({ i, ...at(i) })).filter((p) => p.v >= SHOWN);
  return (
    <View style={{ alignSelf: 'center', height: 380, maxWidth: '100%', aspectRatio: w / h, borderRadius: radius.md, overflow: 'hidden', backgroundColor: '#000' }}>
      <Image source={{ uri: photoUri(image.file) }} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityLabel={label} />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={`0 0 ${w} ${h}`}>
        {BONES.map(([a, b]) => {
          const [p, q] = [at(a), at(b)];
          if (p.v < SHOWN || q.v < SHOWN) return null;
          return <Line key={`${a}-${b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={ACCENT} strokeWidth={stroke} strokeLinecap="round" />;
        })}
        {joints.map((p) => (
          <Circle key={p.i} cx={p.x} cy={p.y} r={stroke * 1.1} fill="#FFFFFF" />
        ))}
      </Svg>
    </View>
  );
}
