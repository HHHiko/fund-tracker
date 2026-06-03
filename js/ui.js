/**
 * ui.js — 界面渲染层
 * 负责基金卡片、汇总栏、分组Tab、弹窗等 UI 元素的渲染
 */

// ==================== 基金列表渲染 ====================

/**
 * 渲染基金列表
 * @param {Object} fundDataMap - { code: realtimeData } 实时数据映射
 */
function renderFundList(fundDataMap) {
  const listEl = document.getElementById('fundList');
  const emptyEl = document.getElementById('emptyState');
  const holdings = getFilteredHoldings();
  const activeGroup = getActiveGroup();

  if (holdings.length === 0) {
    listEl.innerHTML = '';
    emptyEl.style.display = 'flex';
    return;
  }

  emptyEl.style.display = 'none';

  let html = '';
  holdings.forEach(holding => {
    const realtime = fundDataMap[holding.code];
    html += renderFundCard(holding, realtime);
  });

  listEl.innerHTML = html;
}

/**
 * 获取当前筛选后的持仓列表
 */
function getFilteredHoldings() {
  const all = getHoldings();
  const activeGroup = getActiveGroup();
  if (activeGroup === '全部') return all;
  return all.filter(h => h.group === activeGroup);
}

/**
 * 获取当前活跃分组
 */
function getActiveGroup() {
  const activeTab = document.querySelector('.tab-btn.active');
  return activeTab ? activeTab.dataset.group : '全部';
}

/**
 * 渲染单只基金卡片
 */
function renderFundCard(holding, realtime) {
  const hasData = realtime && realtime.fundcode;

  // 基金名称和代码
  const name = hasData ? realtime.name : (holding.name || '加载中...');
  const code = holding.code;
  const group = holding.group;

  // 实时数据
  const gsz = hasData ? realtime.gsz : null;
  const dwjz = hasData ? realtime.dwjz : null;
  const gszzl = hasData ? realtime.gszzl : null;
  const gztime = hasData ? realtime.gztime : null;

  // 收益计算
  let todayGain = null;
  let totalGain = null;
  let totalGainRate = null;
  let marketValue = null;

  if (hasData && holding.shares > 0) {
    if (gsz !== null && dwjz !== null && dwjz > 0) {
      todayGain = (gsz - dwjz) * holding.shares;
    }
    if (gsz !== null && holding.costNAV > 0) {
      totalGain = (gsz - holding.costNAV) * holding.shares;
      totalGainRate = ((gsz - holding.costNAV) / holding.costNAV) * 100;
    }
    if (gsz !== null) {
      marketValue = gsz * holding.shares;
    }
  }

  // 涨跌样式
  const gainClass = (val) => {
    if (val === null || val === undefined) return '';
    return val > 0 ? 'up' : val < 0 ? 'down' : '';
  };

  const formatMoney = (val) => {
    if (val === null || val === undefined) return '--';
    const prefix = val >= 0 ? '+' : '';
    return prefix + val.toFixed(2);
  };

  const formatPercent = (val) => {
    if (val === null || val === undefined) return '--';
    const prefix = val >= 0 ? '+' : '';
    return prefix + val.toFixed(2) + '%';
  };

  const formatNAV = (val) => {
    if (val === null || val === undefined) return '--';
    return val.toFixed(4);
  };

  const arrow = (val) => {
    if (val === null || val === undefined) return '';
    return val > 0 ? ' ▲' : val < 0 ? ' ▼' : '';
  };

  const isUp = gszzl !== null && gszzl > 0;
  const isDown = gszzl !== null && gszzl < 0;
  const cardStatusClass = isUp ? 'card-up' : isDown ? 'card-down' : '';

  return `
    <div class="fund-card ${cardStatusClass}" data-id="${holding.id}" data-code="${code}">
      <div class="card-header">
        <div class="card-title-row">
          <span class="card-name">${escapeHtml(name)}</span>
          <span class="card-code">${code}</span>
        </div>
        <span class="card-group-tag">${escapeHtml(group)}</span>
      </div>

      <div class="card-body">
        <div class="card-main">
          <div class="card-nav-row">
            <span class="nav-label">估算净值</span>
            <span class="nav-value ${gainClass(gszzl)}">${formatNAV(gsz)}</span>
          </div>
          <div class="card-change-row">
            <span class="change-rate ${gainClass(gszzl)}">
              ${formatPercent(gszzl)}${arrow(gszzl)}
            </span>
          </div>
        </div>

        <div class="card-details">
          <div class="detail-row">
            <span class="detail-label">今日收益</span>
            <span class="detail-value ${gainClass(todayGain)}">${formatMoney(todayGain)}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">总收益</span>
            <span class="detail-value ${gainClass(totalGain)}">${formatMoney(totalGain)}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">总收益率</span>
            <span class="detail-value ${gainClass(totalGainRate)}">${formatPercent(totalGainRate)}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">持有市值</span>
            <span class="detail-value">${marketValue ? marketValue.toFixed(2) : '--'}</span>
          </div>
        </div>
      </div>

      <div class="card-footer">
        <div class="card-meta">
          <span class="meta-item">份额: ${holding.shares.toFixed(2)}</span>
          <span class="meta-item">成本: ${holding.costNAV.toFixed(4)}</span>
          <span class="meta-item">净值: ${formatNAV(dwjz)}</span>
        </div>
        <div class="card-actions">
          <button class="icon-btn btn-sm card-edit" data-action="edit" data-id="${holding.id}">✎</button>
        </div>
      </div>

      ${gztime ? `<div class="card-update-time">更新于 ${gztime}</div>` : '<div class="card-update-time loading">加载中...</div>'}
    </div>
  `;
}

// ==================== 汇总栏 ====================

function renderSummaryBar(fundDataMap) {
  const holdings = getFilteredHoldings();
  let todayTotal = 0;
  let totalGain = 0;
  let marketTotal = 0;
  let hasData = false;

  holdings.forEach(h => {
    const rt = fundDataMap[h.code];
    if (rt && rt.fundcode && h.shares > 0) {
      hasData = true;
      if (rt.gsz && rt.dwjz && rt.dwjz > 0) {
        todayTotal += (rt.gsz - rt.dwjz) * h.shares;
      }
      if (rt.gsz && h.costNAV > 0) {
        totalGain += (rt.gsz - h.costNAV) * h.shares;
      }
      if (rt.gsz) {
        marketTotal += rt.gsz * h.shares;
      }
    }
  });

  const formatMoney = (val, showSign) => {
    if (!hasData) return '--';
    const prefix = (showSign && val >= 0) ? '+' : '';
    return prefix + val.toFixed(2);
  };

  const gainClass = (val) => val > 0 ? 'up' : val < 0 ? 'down' : '';

  document.getElementById('sumToday').textContent = formatMoney(todayTotal, true);
  document.getElementById('sumToday').className = 'summary-value ' + gainClass(todayTotal);

  document.getElementById('sumTotal').textContent = formatMoney(totalGain, true);
  document.getElementById('sumTotal').className = 'summary-value ' + gainClass(totalGain);

  document.getElementById('sumMarket').textContent = hasData ? marketTotal.toFixed(2) : '--';
  document.getElementById('sumMarket').className = 'summary-value';
}

// ==================== 分组 Tab ====================

function renderGroupTabs() {
  const groups = getGroups();
  const activeGroup = getActiveGroup();
  const tabsScroll = document.querySelector('#groupTabs .tabs-scroll');

  let html = '';
  // 「全部」固定第一个
  html += `<button class="tab-btn ${activeGroup === '全部' ? 'active' : ''}" data-group="全部">全部</button>`;
  groups.forEach(g => {
    html += `<button class="tab-btn ${activeGroup === g ? 'active' : ''}" data-group="${escapeHtml(g)}">${escapeHtml(g)}</button>`;
  });

  tabsScroll.innerHTML = html;
}

// ==================== 弹窗 ====================

function showModal(title, holding) {
  const overlay = document.getElementById('modalOverlay');
  const modal = document.getElementById('fundModal');
  document.getElementById('modalTitle').textContent = title;

  // 重置表单
  document.getElementById('fundCode').value = '';
  document.getElementById('fundCode').disabled = false;
  document.getElementById('btnFetchFund').style.display = '';
  document.getElementById('fundNameHint').textContent = '';
  document.getElementById('fundNameHint').className = 'form-hint';
  document.getElementById('fundShares').value = '';
  document.getElementById('fundCostNAV').value = '';
  document.getElementById('holdingFields').style.display = 'none';
  document.getElementById('btnDeleteFund').style.display = 'none';

  // 填充分组下拉框
  const groupSelect = document.getElementById('fundGroup');
  groupSelect.innerHTML = '';
  getGroups().forEach(g => {
    const opt = document.createElement('option');
    opt.value = g;
    opt.textContent = g;
    groupSelect.appendChild(opt);
  });

  // 编辑模式：填充已有数据
  if (holding) {
    document.getElementById('fundCode').value = holding.code;
    document.getElementById('fundCode').disabled = true;
    document.getElementById('btnFetchFund').style.display = 'none';
    document.getElementById('fundNameHint').textContent = holding.name;
    document.getElementById('fundNameHint').className = 'form-hint success';
    document.getElementById('fundShares').value = holding.shares;
    document.getElementById('fundCostNAV').value = holding.costNAV;
    document.getElementById('fundGroup').value = holding.group;
    document.getElementById('holdingFields').style.display = 'block';
    document.getElementById('btnDeleteFund').style.display = '';
    document.getElementById('btnDeleteFund').dataset.id = holding.id;
    document.getElementById('btnSaveFund').dataset.editId = holding.id;
  } else {
    document.getElementById('btnSaveFund').dataset.editId = '';
    document.getElementById('btnDeleteFund').dataset.id = '';
  }

  overlay.classList.add('active');
}

function hideModal() {
  document.getElementById('modalOverlay').classList.remove('active');
  document.getElementById('moreModalOverlay').classList.remove('active');
}

function showMoreModal() {
  document.getElementById('moreModalOverlay').classList.add('active');
}

// ==================== Toast 提示 ====================

let toastTimer = null;
function showToast(message, type) {
  const toast = document.getElementById('toast');
  if (toastTimer) clearTimeout(toastTimer);

  toast.textContent = message;
  toast.className = 'toast ' + (type || 'info') + ' active';

  toastTimer = setTimeout(() => {
    toast.classList.remove('active');
  }, 2000);
}

// ==================== 更新状态 ====================

function setRefreshingUI(isRefreshing) {
  const btn = document.getElementById('btnRefresh');
  if (isRefreshing) {
    btn.classList.add('spinning');
  } else {
    btn.classList.remove('spinning');
  }
}

function updateRefreshInfo(text) {
  document.getElementById('refreshInfo').textContent = text;
}

// ==================== 工具函数 ====================

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
