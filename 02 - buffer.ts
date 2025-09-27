import { createReadStream, readFileSync } from 'fs';

console.time('time');

const CR = '\r'.charCodeAt(0);
const NEWLINE = '\n'.charCodeAt(0);
const SPLIT = ';'.charCodeAt(0);
const MINUS = '-'.charCodeAt(0);
const DOT = '.'.charCodeAt(0);
const ZERO = '0'.charCodeAt(0);
const NINE = '9'.charCodeAt(0);
const round = (n: number) => (Math.round(10 * n) / 10).toFixed(1);
const parseNum = (b: Buffer, ln: number) => {
  let sign = 1;
  let i = 0;
  if (b[i] === MINUS) {
    sign = -1;
    i++;
  }
  let num = 0;
  while (i < ln) {
    const c = b[i++];
    if (c === DOT) {
      let factor = 0.1;
      while (i < ln && b[i] >= ZERO && b[i] <= NINE) {
        num += (b[i++] - ZERO) * factor;
        factor *= 0.1;
      }
      break;
    }
    num = num * 10 + (c - ZERO);
  }
  return num * sign;
};

const file = process.argv[2] || 'big';

const map = new Map<string, number[]>();

function handle(name: string, value: number) {
  if (!name) {
    debugger;
  }
  const values = map.get(name);
  if (!values) {
    // min max sum count
    map.set(name, [value, value, value, 1]);
  } else {
    values[0] = Math.min(values[0], value);
    values[1] = Math.max(values[1], value);
    values[2] += value;
    values[3]++;
  }
}

const readStream = createReadStream(`${file}.txt`);
let [namebuffer, nameidx] = [Buffer.allocUnsafe(50), 0];
let [valuebuffer, valueidx] = [Buffer.allocUnsafe(20), 0];
let buildingName = true;
readStream.on('data', (o) => {
  const chunk = o as Buffer;
  for (let i = 0; i < chunk.length; i++) {
    if (buildingName) {
      if (chunk[i] === SPLIT) {
        buildingName = false;
        valueidx = 0;
      } else {
        namebuffer[nameidx++] = chunk[i];
      }
    } else {
      if (chunk[i] === CR) continue;
      if (chunk[i] === NEWLINE) {
        const name = namebuffer.toString('utf-8', 0, nameidx);
        handle(name, parseNum(valuebuffer, valueidx));
        buildingName = true;
        nameidx = 0;
      } else {
        valuebuffer[valueidx++] = chunk[i];
      }
    }
  }
});
readStream.on('end', () => {
  if (nameidx > 0) {
    const name = namebuffer.toString('utf-8', 0, nameidx);
    handle(name, parseNum(valuebuffer, valueidx));
  }
  console.timeLog('time', 'read ok');

  const stations = Array.from(map.keys());
  stations.sort();
  let res = '{';
  for (const name of stations) {
    const values = map.get(name)!;
    const moy = round(values[2] / values[3]);
    res += `${name}=${values[0].toFixed(1)}/${moy}/${values[1].toFixed(1)}, `;
  }
  res = res.slice(0, -2) + '}';
  console.timeLog('time', 'process ok');

  const correct = readFileSync(`${file}.out`, 'utf-8').trim();
  const ok = res === correct;
  console.log(ok ? 'OK' : 'KO');
  if (!ok) {
    console.log(res);
    console.log(correct);
  }
});
