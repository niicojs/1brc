import { cpus } from 'node:os';
import { createReadStream, readFileSync, statSync } from 'fs';
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';

if (isMainThread) {
  const file = process.argv[2] || 'big';

  console.time('time');

  const nbthreads = cpus().length;
  console.log(`Using ${nbthreads} threads`);
  const fileSize = statSync(`${file}.txt`).size;
  const chunkSize = Math.ceil(fileSize / nbthreads);
  const round = (n: number) => (Math.round(10 * n) / 10).toFixed(1);
  let done = 0;
  const map = new Map<string, number[]>();

  for (let i = 0; i < nbthreads; i++) {
    const worker = new Worker(import.meta.filename, {
      workerData: { file, chunkSize, start: i * chunkSize, last: i === nbthreads - 1 },
    });
    worker.on('message', (msg) => {
      const submap = msg as Map<string, number[]>;
      done++;
      for (const [name, values] of submap) {
        const exists = map.get(name);
        if (!exists) {
          map.set(name, values);
        } else {
          exists[0] = Math.min(exists[0], values[0]);
          exists[1] = Math.max(exists[1], values[1]);
          exists[2] += values[2];
          exists[3] += values[3];
        }
      }

      if (done === nbthreads) {
        console.timeLog('time', 'all threads done');

        const stations = Array.from(map.keys());
        stations.sort();
        let res = '{';
        for (const name of stations) {
          const values = map.get(name)!;
          const moy = round(values[2] / values[3]);
          res += `${name}=${values[0].toFixed(1)}/${moy}/${values[1].toFixed(1)}, `;
        }
        res = res.slice(0, -2) + '}';
        console.timeLog('time', 'aggregate ok');

        const correct = readFileSync(`${file}.out`, 'utf-8').trim();
        const ok = res === correct;
        console.log(ok ? 'OK' : 'KO');
        if (!ok) {
          console.log(res);
          console.log(correct);
        }
      }
    });
  }
} else {
  const { file, chunkSize, start, last } = workerData as {
    file: string;
    chunkSize: number;
    start: number;
    last: boolean;
  };

  const CR = '\r'.charCodeAt(0);
  const NEWLINE = '\n'.charCodeAt(0);
  const SPLIT = ';'.charCodeAt(0);
  const MINUS = '-'.charCodeAt(0);
  const DOT = '.'.charCodeAt(0);
  const ZERO = '0'.charCodeAt(0);
  const NINE = '9'.charCodeAt(0);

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

  const readStream = createReadStream(`${file}.txt`, { start, end: start + chunkSize });
  let [namebuffer, nameidx] = [Buffer.allocUnsafe(50), 0];
  let [valuebuffer, valueidx] = [Buffer.allocUnsafe(20), 0];
  let init = start !== 0;
  let buildingName = true;
  readStream.on('data', (o) => {
    const chunk = o as Buffer;
    for (let i = 0; i < chunk.length; i++) {
      if (init) {
        if (chunk[i] === NEWLINE) {
          init = false;
        }
      } else if (buildingName) {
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
    if (last && nameidx > 0) {
      const name = namebuffer.toString('utf-8', 0, nameidx);
      handle(name, parseNum(valuebuffer, valueidx));
    }
    parentPort?.postMessage(map);
  });
}
