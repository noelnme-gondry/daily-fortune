import { access, constants, mkdir, readFile, writeFile, rename, readdir } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import lockfile from 'proper-lockfile';
import path from 'node:path';
import { validOrderId } from '../domain/fortune-products.js';
import { PurchaseError } from './fortune-report.js';

const missingOrder = () => new PurchaseError('주문을 찾을 수 없습니다.', 404);
const missingMember = () => new PurchaseError('등록한 사람을 찾을 수 없습니다.', 404);

async function readJson(file, onMissing) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    if (onMissing) throw onMissing();
    return [];
  }
}

async function replaceJson(file, data) {
  const temp = `${file}.${randomUUID()}.tmp`;
  await writeFile(temp, JSON.stringify(data), { mode: 0o600, flag: 'wx' });
  await rename(temp, file);
}

// 파일 저장소도 PostgreSQL과 같은 주문 및 명단 순번을 사용한다.
export function createOrderStore(directory) {
  function checked(id) {
    if (!validOrderId(id)) throw missingOrder();
    return id;
  }
  const file = id => path.join(directory, checked(id) + '.json');
  const group = id => path.join(directory, 'members', checked(id));
  const get = id => readJson(file(id), missingOrder);
  const members = id => readJson(path.join(group(id), 'index.json'));
  return {
    async checkReady() {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await access(directory, constants.R_OK | constants.W_OK | constants.X_OK);
    },
    // 같은 디렉터리의 다른 서버에서도 구매자별 승인과 원고 갱신을 직렬화한다.
    async withLock(key, operation) {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const target = path.join(directory, '.' + createHash('sha256').update(key).digest('hex'));
      let release;
      try {
        release = await lockfile.lock(target, {
          realpath: false, stale: 60000, update: 5000,
          retries: { retries: 30, minTimeout: 10, maxTimeout: 500, factor: 1.5 },
        });
      } catch {
        throw new PurchaseError('주문 처리 중입니다. 잠시 후 보관함에서 다시 확인해 주세요.', 503);
      }
      try { return await operation(this); }
      finally { await release(); }
    },
    async get(id) { return get(id); },
    async members(id) {
      return (await members(id)).map(({ index, name, createdAt }) => ({ index, name, createdAt }));
    },
    async purchaseKeys(owner) {
      const orders = await this.own(owner);
      for (const order of orders) {
        if (!order.credits || order.status !== 'PAID') continue;
        order.memberKeys = (await members(order.id)).filter(m => m.namedKey)
          .map(({ index, namedKey }) => ({ index, namedKey }));
      }
      return orders;
    },
    async put(order) {
      const dest = file(order.id);
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await replaceJson(dest, order);
    },
    async updatePendingReports(order, reports, adviceHistory) {
      const saved = await get(order.id);
      if (saved.status !== 'PENDING' || saved.tid || !saved.reports || !isDeepStrictEqual(order, saved)) {
        throw new PurchaseError('주문 상태가 바뀌었습니다. 구매 보관함에서 다시 확인해 주세요.', 409);
      }
      await replaceJson(file(saved.id), { ...saved, reports, adviceHistory });
    },
    async member(id, index) {
      const dir = group(id);
      if (!Number.isSafeInteger(index) || index < 1) throw missingMember();
      return readJson(path.join(dir, index + '.json'), missingMember);
    },
    // 호출자는 주문 잠금을 잡고 있다. 명단을 마지막에 교체해야 저장 중단 시 순번이 소모되지 않는다.
    async addMembers(id, start, batch, createdAt) {
      const list = await members(id);
      if (list.length !== start) throw new PurchaseError('다른 등록이 먼저 처리되었습니다. 남은 선택권을 확인해 주세요.', 409);
      const dir = group(id);
      await mkdir(dir, { recursive: true, mode: 0o700 });
      for (const { name, content, namedKey } of batch) {
        const index = list.length + 1;
        await replaceJson(path.join(dir, index + '.json'), { index, name, content });
        list.push({ index, name, createdAt, namedKey });
      }
      await replaceJson(path.join(dir, 'index.json'), list);
    },
    async own(owner) {
      let names;
      try { names = await readdir(directory); }
      catch (error) {
        if (error.code === 'ENOENT') return [];
        throw error;
      }
      const orders = [];
      for (const name of names) {
        if (!name.endsWith('.json') || !validOrderId(name.slice(0, -5))) continue;
        const order = await get(name.slice(0, -5));
        if (order.owner === owner) orders.push(order);
      }
      return orders.sort((a, b) => b.createdAt - a.createdAt);
    },
  };
}
