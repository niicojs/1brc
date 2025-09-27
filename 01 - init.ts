import { createReadStream, readFileSync } from 'fs';

const file = process.argv[2] || 'rounding';

console.time('time');

const round = (n: number) => (Math.round(10 * n) / 10).toFixed(1);

const map = new Map<string, number[]>();

function handle(line: string) {
  for (let i = 1; i < line.length; i++) {
    if (line[i] === ';') {
      const name = line.slice(0, i);
      const value = +line.slice(i + 1);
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
      break;
    }
  }
}

const readStream = createReadStream(`${file}.txt`, 'utf-8');
let left: string = '';
readStream.on('data', (chunk) => {
  let last = 0;
  for (let i = 0; i < chunk.length; i++) {
    if (chunk[i] === '\n') {
      handle(left + chunk.slice(last, i));
      last = i + 1;
      left = '';
    }
  }
  if (last !== chunk.length) {
    left = chunk.slice(last) as string;
  }
});
readStream.on('end', () => {
  handle(left);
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
