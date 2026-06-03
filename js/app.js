/**
 * app.js — 主逻辑层
 * 初始化、事件绑定、自动刷新、各模块协调
 */

// ==================== 全局状态 ====================

let fundDataCache = {};        // { code: realtimeData } 实时数据缓存
let isRefreshing = false;
let autoRefreshTimer = null;
const AUTO_REFRESH_INTERVAL = 30000; // 30秒自动刷新

// ==================== 初始化 ====================

function init() {
  applyTheme();
  renderGroupTabs();
  refreshData();
  bindEvents();
  startAutoRefresh();
}

// ==================== 数据刷新 ====================

async function refreshData(silent) {
  // 允许多个 silent 刷新排队，但非 silent 刷新不可重复
  if (!silent && isRefreshing) return;
  isRefreshing = true;

  try {
    const codes = getHoldingCodes();

    if (codes.length === 0) {
      fundDataCache = {};
      renderAll(fundDataCache);
      updateRefreshInfo('点击下方按钮添加基金');
      setRefreshingUI(false);
      return;
    }

    if (!silent) {
      setRefreshingUI(true);
      updateRefreshInfo('正在刷新...');
    }

    const result = await fetchAllFundsData(codes, (loaded, total) => {
      if (!silent) {
        updateRefreshInfo(`刷新中 ${loaded}/${total}`);
      }
    });

    // 合并数据（保留上次成功的缓存）
    fundDataCache = { ...fundDataCache, ...result.data };

    // 显示错误提示（新添加的基金静默失败时也提示）
    const errorCodes = Object.keys(result.errors);
    if (errorCodes.length > 0) {
      const firstError = result.errors[errorCodes[0]];
      showToast(`${errorCodes.length} 只基金加载失败: ${firstError}`, 'error');
    }

    renderAll(fundDataCache);

    const now = new Date();
    const timeStr = now.getHours().toString().padStart(2, '0') + ':' +
                     now.getMinutes().toString().padStart(2, '0') + ':' +
                     now.getSeconds().toString().padStart(2, '0');
    const successCount = Object.keys(result.data).length;
    updateRefreshInfo(`已更新 ${timeStr} · ${successCount}/${codes.length} 成功`);
    setRefreshingUI(false);
  } finally {
    // 确保 isRefreshing 总会被重置
    isRefreshing = false;
  }
}

function renderAll(dataMap) {
  renderFundList(dataMap);
  renderSummaryBar(dataMap);
}

// ==================== 自动刷新 ====================

function startAutoRefresh() {
  stopAutoRefresh();
  autoRefreshTimer = setInterval(() => {
    // 页面不可见时跳过
    if (document.hidden) return;
    refreshData(true);
  }, AUTO_REFRESH_INTERVAL);
}

function stopAutoRefresh() {
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
}

// 页面可见性变化时处理
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    // 页面恢复可见时立即刷新一次
    refreshData(true);
    startAutoRefresh();
  } else {
    stopAutoRefresh();
  }
});

// ==================== 事件绑定 ====================

function bindEvents() {
  // 添加基金按钮
  document.getElementById('btnAddFund').addEventListener('click', () => {
    showModal('添加基金', null);
  });

  // 关闭弹窗
  document.getElementById('btnModalClose').addEventListener('click', hideModal);
  document.getElementById('modalOverlay').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) hideModal();
  });

  // 查询基金代码
  document.getElementById('btnFetchFund').addEventListener('click', handleFetchFund);

  // 保存基金
  document.getElementById('btnSaveFund').addEventListener('click', handleSaveFund);

  // 删除基金
  document.getElementById('btnDeleteFund').addEventListener('click', handleDeleteFund);

  // 刷新按钮
  document.getElementById('btnRefresh').addEventListener('click', () => refreshData(false));

  // 主题切换
  document.getElementById('btnTheme').addEventListener('click', toggleTheme);

  // 更多操作
  document.getElementById('btnMore').addEventListener('click', showMoreModal);
  document.getElementById('btnMoreClose').addEventListener('click', hideModal);
  document.getElementById('moreModalOverlay').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) hideModal();
  });

  // 导出
  document.getElementById('btnExport').addEventListener('click', handleExport);

  // 导入
  document.getElementById('btnImport').addEventListener('click', () => {
    document.getElementById('importFile').click();
  });
  document.getElementById('importFile').addEventListener('change', handleImport);

  // 管理分组
  document.getElementById('btnManageGroups').addEventListener('click', handleManageGroups);

  // 清除全部
  document.getElementById('btnClearAll').addEventListener('click', handleClearAll);

  // 添加分组
  document.getElementById('btnAddGroup').addEventListener('click', handleAddGroup);

  // 分组 Tab 切换（事件委托）
  document.querySelector('#groupTabs .tabs-scroll').addEventListener('click', (e) => {
    if (e.target.classList.contains('tab-btn')) {
      // 切换 active
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      // 重新渲染
      renderAll(fundDataCache);
    }
  });

  // 基金卡片编辑按钮（事件委托）
  document.getElementById('fundList').addEventListener('click', (e) => {
    // 编辑按钮
    if (e.target.closest('[data-action="edit"]')) {
      const btn = e.target.closest('[data-action="edit"]');
      const id = btn.dataset.id;
      const holding = getHoldingById(id);
      if (holding) {
        showModal('编辑基金', holding);
      }
    }
  });

  // 键盘事件：回车搜索
  document.getElementById('fundCode').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleFetchFund();
    }
  });
}

// ==================== 业务处理 ====================

async function handleFetchFund() {
  const codeInput = document.getElementById('fundCode');
  const code = codeInput.value.trim();
  const hint = document.getElementById('fundNameHint');

  if (!code || code.length !== 6 || !/^\d{6}$/.test(code)) {
    hint.textContent = '请输入6位数字基金代码';
    hint.className = 'form-hint error';
    return;
  }

  hint.textContent = '查询中...';
  hint.className = 'form-hint';

  try {
    const data = await fetchFundData(code);
    // 缓存查询结果，供保存后立即渲染使用
    fundDataCache[code] = data;
    hint.textContent = `✅ ${data.name}`;
    hint.className = 'form-hint success';
    document.getElementById('holdingFields').style.display = 'block';

    // 如果净值日期不是今天，给个提示
    if (data.jzrq) {
      const today = new Date().toISOString().slice(0, 10);
      if (data.jzrq !== today) {
        hint.textContent += `（净值日期: ${data.jzrq}）`;
      }
    }
  } catch (err) {
    hint.textContent = '❌ ' + err.message;
    hint.className = 'form-hint error';
  }
}

function handleSaveFund() {
  const code = document.getElementById('fundCode').value.trim();
  const shares = document.getElementById('fundShares').value;
  const costNAV = document.getElementById('fundCostNAV').value;
  const group = document.getElementById('fundGroup').value;
  const nameHint = document.getElementById('fundNameHint');
  const editId = document.getElementById('btnSaveFund').dataset.editId;

  // 验证
  if (!code || code.length !== 6) {
    showToast('请输入有效的基金代码', 'error');
    return;
  }

  if (!shares || parseFloat(shares) <= 0) {
    showToast('请输入有效的持有份额', 'error');
    return;
  }

  if (!costNAV || parseFloat(costNAV) <= 0) {
    showToast('请输入有效的成本净值', 'error');
    return;
  }

  let fundName = '';
  // 从已有数据中获取名称
  if (fundDataCache[code]) {
    fundName = fundDataCache[code].name;
  } else if (nameHint.textContent.includes('✅')) {
    fundName = nameHint.textContent.replace('✅', '').replace(/（净值日期.*）/, '').trim();
  }

  if (editId) {
    // 编辑模式
    updateHolding(editId, {
      shares: shares,
      costNAV: costNAV,
      group: group,
      name: fundName || undefined
    });
    showToast('基金信息已更新', 'success');
  } else {
    // 新增模式
    addHolding({
      code: code,
      name: fundName || ('基金' + code),
      shares: shares,
      costNAV: costNAV,
      group: group
    });
    showToast('基金已添加', 'success');
  }

  hideModal();
  renderGroupTabs();
  // 立即用缓存数据渲染（显示卡片，即使数据暂未刷新）
  renderAll(fundDataCache);
  // 然后异步获取最新数据
  refreshData(true);
}

function handleDeleteFund() {
  const id = document.getElementById('btnDeleteFund').dataset.id;
  if (!id) return;

  const holding = getHoldingById(id);
  if (!holding) return;

  if (confirm(`确定要删除「${holding.name}」(${holding.code}) 吗？`)) {
    deleteHolding(id);
    hideModal();
    renderGroupTabs();

    // 清理缓存中不再使用的数据
    const remainingCodes = new Set(getHoldingCodes());
    Object.keys(fundDataCache).forEach(code => {
      if (!remainingCodes.has(code)) delete fundDataCache[code];
    });

    renderAll(fundDataCache);
    showToast('基金已删除', 'success');
  }
}

function handleExport() {
  try {
    const data = exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fund-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    hideModal();
    showToast('数据已导出', 'success');
  } catch (err) {
    showToast('导出失败: ' + err.message, 'error');
  }
}

function handleImport(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const data = JSON.parse(e.target.result);
      const count = importData(data);
      hideModal();
      renderGroupTabs();
      refreshData(true);
      showToast(`成功导入 ${count} 只基金`, 'success');
    } catch (err) {
      showToast('导入失败: ' + err.message, 'error');
    }
  };
  reader.readAsText(file);
  event.target.value = ''; // 清空 input 以支持重复选择同一文件
}

function handleManageGroups() {
  hideModal();
  const groups = getGroups();

  let message = '当前分组:\n\n';
  groups.forEach((g, i) => {
    const count = getHoldings().filter(h => h.group === g).length;
    message += `${i + 1}. ${g} (${count}只基金)\n`;
  });
  message += '\n输入新分组名称可新建分组';

  const input = prompt(message, '');
  if (input && input.trim()) {
    const name = input.trim();
    if (addGroup(name)) {
      renderGroupTabs();
      showToast(`分组「${name}」已创建`, 'success');
    } else {
      showToast(`分组「${name}」已存在`, 'error');
    }
  }
}

function handleAddGroup() {
  const name = prompt('请输入新分组名称：');
  if (name && name.trim()) {
    if (addGroup(name.trim())) {
      renderGroupTabs();
      showToast(`分组「${name.trim()}」已创建`, 'success');
    } else {
      showToast(`分组「${name.trim()}」已存在`, 'error');
    }
  }
}

function handleClearAll() {
  if (confirm('确定要清除全部数据吗？此操作不可恢复！\n\n建议先导出数据备份。')) {
    if (confirm('再次确认：清除所有基金和分组数据？')) {
      clearAllData();
      fundDataCache = {};
      renderGroupTabs();
      renderAll(fundDataCache);
      hideModal();
      showToast('全部数据已清除', 'success');
    }
  }
}

// ==================== 主题 ====================

function applyTheme() {
  const theme = getTheme();
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

  if (theme === 'dark' || (theme === 'auto' && prefersDark)) {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.setAttribute('data-theme', 'light');
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  setTheme(next);
}

// 监听系统主题变化
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (getTheme() === 'auto') {
    applyTheme();
  }
});

// ==================== 下拉刷新 ====================

let pullState = {
  startY: 0,
  currentY: 0,
  isPulling: false,
  isRefreshing: false,
  threshold: 60 // 触发刷新的下拉距离
};

function initPullToRefresh() {
  const pullIndicator = document.getElementById('pullIndicator');

  document.addEventListener('touchstart', (e) => {
    // 只在页面顶部且非刷新状态时才启用下拉
    if (window.scrollY > 5 || pullState.isRefreshing) return;
    pullState.startY = e.touches[0].clientY;
    pullState.isPulling = true;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!pullState.isPulling) return;

    pullState.currentY = e.touches[0].clientY;
    const diff = pullState.currentY - pullState.startY;

    // 只有向下拉才触发
    if (diff > 20 && window.scrollY <= 2) {
      pullIndicator.classList.add('pulling');
      if (diff > pullState.threshold) {
        pullIndicator.querySelector('.pull-text').textContent = '松开立即刷新';
      } else {
        pullIndicator.querySelector('.pull-text').textContent = '下拉刷新';
      }
    }
  }, { passive: true });

  document.addEventListener('touchend', () => {
    if (!pullState.isPulling) return;

    const diff = pullState.currentY - pullState.startY;
    pullIndicator.classList.remove('pulling');

    if (diff > pullState.threshold && window.scrollY <= 2) {
      // 触发刷新
      pullState.isRefreshing = true;
      pullIndicator.classList.add('refreshing');
      pullIndicator.querySelector('.pull-text').textContent = '正在刷新...';

      refreshData(false).then(() => {
        finishPullRefresh();
      }).catch(() => {
        finishPullRefresh();
      });
    }

    pullState.isPulling = false;
    pullState.startY = 0;
    pullState.currentY = 0;
  });
}

function finishPullRefresh() {
  const pullIndicator = document.getElementById('pullIndicator');
  pullState.isRefreshing = false;
  pullIndicator.classList.remove('refreshing');
  pullIndicator.querySelector('.pull-text').textContent = '下拉刷新';
  showToast('刷新完成', 'success');
}

// ==================== 启动 ====================

document.addEventListener('DOMContentLoaded', () => {
  init();
  initPullToRefresh();
});
