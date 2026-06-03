/**
 * store.js — 数据存储层
 * 使用 localStorage 持久化基金持仓和分组数据
 */

const STORE_KEYS = {
  HOLDINGS: 'fundHoldings',
  GROUPS: 'fundGroups',
  THEME: 'fundTheme'
};

// ==================== 基金持仓 CRUD ====================

function getHoldings() {
  try {
    const raw = localStorage.getItem(STORE_KEYS.HOLDINGS);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('读取持仓数据失败:', e);
    return [];
  }
}

function saveHoldings(holdings) {
  try {
    localStorage.setItem(STORE_KEYS.HOLDINGS, JSON.stringify(holdings));
  } catch (e) {
    console.error('保存持仓数据失败:', e);
    throw new Error('存储空间不足，请清理部分数据');
  }
}

function addHolding(fund) {
  const holdings = getHoldings();
  const newFund = {
    id: 'fund_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    code: fund.code,
    name: fund.name,
    shares: parseFloat(fund.shares) || 0,
    costNAV: parseFloat(fund.costNAV) || 0,
    group: fund.group || '默认分组',
    addedAt: Date.now()
  };
  holdings.push(newFund);
  saveHoldings(holdings);
  return newFund;
}

function updateHolding(id, data) {
  const holdings = getHoldings();
  const index = holdings.findIndex(h => h.id === id);
  if (index === -1) return null;

  if (data.shares !== undefined) holdings[index].shares = parseFloat(data.shares) || 0;
  if (data.costNAV !== undefined) holdings[index].costNAV = parseFloat(data.costNAV) || 0;
  if (data.group !== undefined) holdings[index].group = data.group;
  if (data.name !== undefined) holdings[index].name = data.name;

  saveHoldings(holdings);
  return holdings[index];
}

function deleteHolding(id) {
  const holdings = getHoldings();
  const filtered = holdings.filter(h => h.id !== id);
  if (filtered.length === holdings.length) return false;
  saveHoldings(filtered);
  return true;
}

function getHoldingById(id) {
  return getHoldings().find(h => h.id === id) || null;
}

function getHoldingCodes() {
  return [...new Set(getHoldings().map(h => h.code))];
}

// ==================== 分组管理 ====================

function getGroups() {
  try {
    const raw = localStorage.getItem(STORE_KEYS.GROUPS);
    return raw ? JSON.parse(raw) : ['默认分组'];
  } catch (e) {
    return ['默认分组'];
  }
}

function saveGroups(groups) {
  localStorage.setItem(STORE_KEYS.GROUPS, JSON.stringify(groups));
}

function addGroup(name) {
  const groups = getGroups();
  if (groups.includes(name)) return false;
  groups.push(name);
  saveGroups(groups);
  return true;
}

function renameGroup(oldName, newName) {
  const groups = getGroups();
  const index = groups.indexOf(oldName);
  if (index === -1) return false;

  // 重命名分组时，同步更新所有该分组下的基金
  groups[index] = newName;
  saveGroups(groups);

  const holdings = getHoldings();
  holdings.forEach(h => {
    if (h.group === oldName) h.group = newName;
  });
  saveHoldings(holdings);
  return true;
}

function deleteGroup(name) {
  const groups = getGroups();
  const index = groups.indexOf(name);
  if (index === -1) return false;

  // 将该分组下的基金移到「默认分组」
  const holdings = getHoldings();
  holdings.forEach(h => {
    if (h.group === name) h.group = '默认分组';
  });
  saveHoldings(holdings);

  groups.splice(index, 1);
  saveGroups(groups);
  return true;
}

// ==================== 导入/导出 ====================

function exportData() {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    holdings: getHoldings(),
    groups: getGroups()
  };
}

function importData(jsonData) {
  if (!jsonData || !jsonData.holdings || !Array.isArray(jsonData.holdings)) {
    throw new Error('数据格式不正确');
  }

  // 合并导入：保留已存在的分组
  if (jsonData.groups && Array.isArray(jsonData.groups)) {
    const existing = getGroups();
    const merged = [...new Set([...existing, ...jsonData.groups])];
    saveGroups(merged);
  }

  // 合并基金（以代码+分组去重）
  const existing = getHoldings();
  const existingKeys = new Set(existing.map(h => h.code + '|' + h.group));
  const newFunds = jsonData.holdings.filter(h => !existingKeys.has(h.code + '|' + h.group));

  saveHoldings([...existing, ...newFunds]);
  return newFunds.length;
}

function clearAllData() {
  localStorage.removeItem(STORE_KEYS.HOLDINGS);
  localStorage.removeItem(STORE_KEYS.GROUPS);
}

// ==================== 主题 ====================

function getTheme() {
  return localStorage.getItem(STORE_KEYS.THEME) || 'auto';
}

function setTheme(theme) {
  localStorage.setItem(STORE_KEYS.THEME, theme);
}
