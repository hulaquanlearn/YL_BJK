const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { ApiError } = require('./utils');
const { workshopForRole } = require('./workshop-scope');

const LIMIT = 3;
const active = new Set();
const canAsk = user => user?.role === 'admin' || Boolean(workshopForRole(user?.role));
function requireAsker(user) {
  if (!canAsk(user) || !/^[1-9]\d*$/.test(String(user.id))) {
    throw new ApiError(403, '仅系统管理员和车间管理员可以使用知识问答');
  }
}
const day = now => new Date(new Date(now).getTime() + 8 * 3600000).toISOString().slice(0, 10);

function createUsage(auditRoot, {
  now = () => new Date(), authorize = requireAsker, name = '知识问答',
  isUnlimited = user => user.role === 'admin', shouldCount = value => !value?.degraded && !value?.restricted,
  exhaustionDetails = () => undefined
} = {}) {
  const root = path.resolve(auditRoot, '.knowledge-usage');
  const filename = user => path.join(root, String(user.id) + '.json');

  async function load(user) {
    try {
      const ledger = JSON.parse(await fs.readFile(filename(user), 'utf8'));
      if (ledger.schema !== 1 || ledger.accountId !== String(user.id) || !Array.isArray(ledger.entries) ||
        ledger.entries.some(entry => typeof entry.id !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.day) || !['pending', 'done'].includes(entry.state))) {
        throw Error('Invalid usage ledger');
      }
      return ledger;
    } catch (error) {
      if (error.code === 'ENOENT') return { schema: 1, accountId: String(user.id), entries: [] };
      throw new ApiError(503, `${name}次数记录暂不可读，请联系管理员`);
    }
  }

  async function save(user, ledger) {
    const file = filename(user);
    const temporary = file + '.' + crypto.randomUUID() + '.tmp';
    try {
      await fs.mkdir(root, { recursive: true, mode: 0o700 });
      await fs.writeFile(temporary, JSON.stringify(ledger), { flag: 'wx', mode: 0o600 });
      await fs.rename(temporary, file);
    } catch {
      throw new ApiError(503, `${name}次数记录暂不可写，请联系管理员`);
    } finally {
      await fs.unlink(temporary).catch(() => {});
    }
  }

  function quota(user, ledger, date = day(now())) {
    const unlimited = isUnlimited(user);
    const used = unlimited ? 0 : ledger.entries.filter(entry => entry.day === date).length;
    return { date, unlimited, limit: unlimited ? null : LIMIT, used, remaining: unlimited ? null : Math.max(0, LIMIT - used) };
  }

  async function usage(user) {
    authorize(user);
    return quota(user, isUnlimited(user) ? { entries: [] } : await load(user));
  }

  async function execute(user, fn) {
    authorize(user);
    if (isUnlimited(user)) return { value: await fn(), quota: quota(user, { entries: [] }) };
    const key = filename(user);
    if (active.has(key)) throw new ApiError(429, `当前账号已有${name}正在进行，请稍候`);
    active.add(key);
    try {
      const ledger = await load(user);
      const current = quota(user, ledger);
      if (current.remaining === 0) throw new ApiError(429, `今日${name}已达${LIMIT}次上限，请北京时间零点后再试`, exhaustionDetails(current));
      const entry = { id: crypto.randomUUID(), day: current.date, state: 'pending' };
      ledger.entries = ledger.entries.filter(item => item.day === entry.day);
      ledger.entries.push(entry);
      await save(user, ledger);

      let value;
      try {
        value = await fn();
        if (shouldCount(value)) entry.state = 'done';
      } finally {
        if (entry.state === 'pending') ledger.entries = ledger.entries.filter(item => item !== entry);
        await save(user, ledger);
      }
      return { value, quota: quota(user, ledger) };
    } finally {
      active.delete(key);
    }
  }

  return { usage, execute };
}

module.exports = { LIMIT, canAsk, requireAsker, createUsage };
