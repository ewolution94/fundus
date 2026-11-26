// F-914's plate: a SQLite file as a cylinder of pages, its lid lifted off, and one table drawn out
// of it as a grid: a header, rows, the sorted column marked, a page of 100 measured.
import { c, o, h, f, rect, r2, dimV, leader, type Figure } from '../../lib/plate.ts';

const CX = 40;
const RX = 22;
const RY = 7;
const TOP = 40;
const BOTTOM = 96;

const arc = (y: number, sweep: 0 | 1) => `M${CX - RX} ${y}A${RX} ${RY} 0 0 ${sweep} ${CX + RX} ${y}`;

const figure: Figure = () => {
  const gx = 76;
  const gy = 22;
  const gw = 50;
  const rowH = 9;
  let rows = '';
  for (let i = 1; i <= 6; i++) rows += `M${gx} ${gy + 8 + i * rowH}H${gx + gw}`;
  const cols = `M${gx + 14} ${gy}V${gy + 8 + 7 * rowH}M${gx + 34} ${gy}V${gy + 8 + 7 * rowH}`;
  const bottom = gy + 8 + 7 * rowH;
  return [
    // The cylinder: sides and bottom, the bands of pages, the open rim, and the lid lifted.
    o(`M${CX - RX} ${TOP}V${BOTTOM}A${RX} ${RY} 0 0 0 ${CX + RX} ${BOTTOM}V${TOP}`, 0.05, 0.5),
    c(arc(TOP + 18, 0) + arc(TOP + 36, 0), 0.35, 0.3),
    o(`${arc(TOP, 1)}${`A${RX} ${RY} 0 0 1 ${CX - RX} ${TOP}`}`, 0.3, 0.3),
    h(`M${CX - RX + 2} ${TOP - 18}A${RX} ${RY} 0 0 1 ${CX + RX + 2} ${TOP - 22}A${RX} ${RY} 0 0 1 ${CX - RX + 2} ${TOP - 18}`, 0.6),
    // The table drawn out: frame, header, rows, columns; the sorted column hatched lightly.
    o(rect(gx, gy, gw, bottom - gy), 0.55, 0.4, null, 'w'),
    o(`M${gx} ${gy + 8}H${gx + gw}`, 0.8, 0.15),
    c(rows + cols, 0.85, 0.3),
    f(rect(gx + 14, gy, 20, 8), 0.95),
    c(`M${CX + RX} ${TOP + 10}L${gx} ${gy + 30}`, 0.7, 0.2),
    dimV(gx + gw + 6, gy + 8, bottom, '100', { ext: [[gx + gw, gy + 8], [gx + gw, bottom]] }),
    leader(gx + 24, bottom + 1.6, gx + 16, bottom + 12, 'SQL', { a: 'end' }),
  ].join('');
};
export default figure;
