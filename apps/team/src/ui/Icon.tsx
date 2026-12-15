// Line icons (the same drawings as the current POS), drawn with react-native-svg.
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { C } from "../lib/theme";

const P: Record<string, (c: string) => React.ReactNode> = {
  chart: () => <Path d="M5 20V10M12 20V4M19 20v-7" />,
  list: () => <><Path d="M8 6h12M8 12h12M8 18h12" /><Circle cx={4} cy={6} r={1} /><Circle cx={4} cy={12} r={1} /><Circle cx={4} cy={18} r={1} /></>,
  clock: () => <><Circle cx={12} cy={12} r={9} /><Path d="M12 7v5l3 2" /></>,
  cal: () => <><Rect x={3} y={5} width={18} height={16} rx={2} /><Path d="M3 10h18M8 3v4M16 3v4" /></>,
  task: () => <><Rect x={4} y={4} width={16} height={16} rx={3} /><Path d="m8 12 3 3 5-6" /></>,
  chat: () => <Path d="M4 5h16v11H9l-5 4z" />,
  req: () => <><Path d="M7 3h10v18H7z" /><Path d="M10 8h4M10 12h4M10 16h2" /></>,
  kb: () => <><Path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><Path d="M4 21a2 2 0 0 1 2-2h13v2" /></>,
  bike: () => <><Circle cx={6} cy={17} r={3} /><Circle cx={18} cy={17} r={3} /><Path d="M6 17 9 9h5l4 8M12 9l-1-3h-2" /></>,
  send: () => <Path d="m4 12 16-8-6 16-2-6z" />,
  grp: () => <><Circle cx={9} cy={8} r={3.5} /><Path d="M2 20a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 4 6" /></>,
  mega: () => <Path d="M3 10v4h3l8 5V5L6 10zM18 9a4 4 0 0 1 0 6" />,
  back: () => <Path d="M15 18 9 12l6-6" />,
  next: () => <Path d="m9 18 6-6-6-6" />,
  x: () => <Path d="M6 6l12 12M18 6 6 18" />,
  check: () => <Path d="M5 12l5 5L20 7" />,
  search: () => <><Circle cx={11} cy={11} r={7} /><Path d="m20 20-3.5-3.5" /></>,
  sun: () => <><Circle cx={12} cy={12} r={4} /><Path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: () => <Path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />,
  device: () => <><Rect x={4} y={3} width={16} height={12} rx={2} /><Path d="M9 21h6M12 15v6" /></>,
  bowl: () => <><Path d="M3 11h18a9 9 0 0 1-18 0Z" /><Path d="M12 4v4M9 6l1 2M15 6l-1 2" /></>,   // also drawn for a name not listed here
};
export function Icon({ name, size = 22, color = C.mut, sw = 1.8 }: { name: keyof typeof P | string; size?: number; color?: string; sw?: number }) {
  const draw = P[name] || P.bowl;
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">{draw(color)}</Svg>;
}
