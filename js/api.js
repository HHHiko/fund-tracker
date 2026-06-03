/**
 * api.js — 基金数据接口层
 * 通过 JSONP 方式请求天天基金实时估值数据
 */

const API_CONFIG = {
  // 天天基金实时估值接口
  FUND_GZ_URL: 'https://fundgz.1234567.com.cn/js',
  // 请求超时时间（毫秒）
  TIMEOUT: 10000,
  // 请求间隔（毫秒），避免同时发太多请求被限流
  REQUEST_DELAY: 200
};

/**
 * 获取单只基金实时估值数据
 * @param {string} code - 6位基金代码
 * @returns {Promise<Object>} 基金实时数据
 */
function fetchFundData(code) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    let settled = false;
    let timeoutId = null;

    // 清理函数
    function cleanup() {
      if (timeoutId) clearTimeout(timeoutId);
      if (script.parentNode) script.parentNode.removeChild(script);
      delete window.jsonpgz;
    }

    // 超时处理
    timeoutId = setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error(`基金 ${code} 数据请求超时`));
      }
    }, API_CONFIG.TIMEOUT);

    // 定义 JSONP 回调（天天基金固定回调名为 jsonpgz）
    window.jsonpgz = function(data) {
      if (!settled) {
        settled = true;
        cleanup();
        // 检查数据有效性
        if (data && data.fundcode) {
          resolve({
            fundcode: data.fundcode,
            name: data.name || '未知基金',
            jzrq: data.jzrq || '',
            dwjz: parseFloat(data.dwjz) || 0,
            gsz: parseFloat(data.gsz) || 0,
            gszzl: parseFloat(data.gszzl) || 0,
            gztime: data.gztime || ''
          });
        } else {
          reject(new Error(`基金 ${code} 数据无效`));
        }
      }
    };

    // 错误处理
    script.onerror = function() {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error(`基金 ${code} 数据加载失败，请检查网络或代码是否正确`));
      }
    };

    // 发起请求
    script.src = `${API_CONFIG.FUND_GZ_URL}/${code}.js?rt=${Date.now()}`;
    document.body.appendChild(script);
  });
}

/**
 * 批量获取多只基金数据（串行请求，带延迟避免限流）
 * @param {string[]} codes - 基金代码数组
 * @param {Function} onProgress - 进度回调 (loadedCount, totalCount)
 * @returns {Promise<Object>} { data: {code: data}, errors: {code: error} }
 */
async function fetchAllFundsData(codes, onProgress) {
  const result = { data: {}, errors: {} };
  const total = codes.length;

  for (let i = 0; i < codes.length; i++) {
    const code = codes[i];
    try {
      result.data[code] = await fetchFundData(code);
    } catch (err) {
      result.errors[code] = err.message;
    }

    if (onProgress) onProgress(i + 1, total);

    // 请求间隔，避免被限流
    if (i < codes.length - 1) {
      await sleep(API_CONFIG.REQUEST_DELAY);
    }
  }

  return result;
}

/**
 * 请求错误重试
 * @param {string} code - 基金代码
 * @param {number} maxRetries - 最大重试次数
 * @returns {Promise<Object>}
 */
async function fetchFundDataWithRetry(code, maxRetries = 2) {
  let lastError;
  for (let i = 0; i <= maxRetries; i++) {
    try {
      return await fetchFundData(code);
    } catch (err) {
      lastError = err;
      if (i < maxRetries) {
        await sleep(500); // 重试前等待
      }
    }
  }
  throw lastError;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
