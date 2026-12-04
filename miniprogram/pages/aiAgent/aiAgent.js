const api = require('../../services/api.js');
const auth = require('../../services/auth.js');
const config = require('../../config.js');
const { inventoryWorkshopName } = require('../../services/inventory-display.js');

const RESULTS = {
  inventory: { title: '库存查询', source: '实时库存' },
  knowledge: { title: '设备与知识资料', source: '工程知识库' },
  maintenance: { title: '故障与维修查询', source: '工程知识库' },
  clarify: { title: '请补充查询条件', source: '' },
  message: { title: '查询结果', source: '' }
};

const EMPTY_RESULT = {
  resultTitle: '',
  resultSource: '',
  resultText: '',
  resultItems: [],
  clarificationOptions: []
};

function quotaLabel(quota) {
  if (quota?.unlimited) return '智能问询不限次数';
  if (Number.isInteger(quota?.remaining) && Number.isInteger(quota?.limit)) {
    return `今日剩余 ${quota.remaining} / ${quota.limit} 次`;
  }
  return '每日 3 次，北京时间零点重置';
}

function displayItem(item) {
  const url = String(item.url || '');
  const inventoryId = url.match(/^\/inventory\?inventoryId=([1-9]\d*)(?:&|$)/)?.[1] || '';
  return {
    ...item,
    inventoryId,
    workshopName: inventoryWorkshopName(item.workshopCode),
    knowledgeUrl: /^\/knowledge(?:\?|$)/.test(url) ? url : '',
    hasQuantity: Boolean(inventoryId) && item.quantity !== null && item.quantity !== undefined
  };
}

Page({
  data: {
    canReadKnowledge: false,
    userQuestion: '',
    isLoading: false,
    quotaText: '',
    submittedQuestion: '',
    inventorySuggestions: ['有多少种备件', '一共有多少库存', '有哪些低库存备件'],
    knowledgeSuggestions: ['刮板机有哪些设备资料', '输送机皮带跑偏怎么排查'],
    ...EMPTY_RESULT
  },

  onShow() {
    if (!auth.requireLogin()) return;
    const user = auth.getUser();
    const account = JSON.stringify([user?.id, user?.username, user?.role, user?.inquiryUnlimited, auth.getToken()]);
    if (this.account !== account) {
      this.account = account;
      this.clearInquiry();
      this.setData({ quotaText: quotaLabel({ unlimited: user?.role === 'admin' || user?.inquiryUnlimited === true }) });
    }
    this.setData({ canReadKnowledge: !auth.isRawEmployee(user) });
  },

  onUnload() {
    this.queryVersion = (this.queryVersion || 0) + 1;
  },

  handleInput(event) {
    this.setData({ userQuestion: event.detail.value || '' });
  },

  useSuggestion(event) {
    this.setData({ userQuestion: event.currentTarget.dataset.text || '' });
  },

  callAi() {
    return this.inquire(String(this.data.userQuestion || '').trim());
  },

  chooseClarification(event) {
    const option = this.data.clarificationOptions[Number(event.currentTarget.dataset.index)];
    const question = this.data.submittedQuestion;
    if (!option || !question || this.data.isLoading) return;
    this.setData({ userQuestion: question });
    return this.inquire(question, option);
  },

  async inquire(question, option = {}) {
    if (this.data.isLoading) return;
    if (!question) {
      wx.showToast({ title: '请输入要查询的问题', icon: 'none' });
      return;
    }
    const version = this.queryVersion = (this.queryVersion || 0) + 1;
    const token = auth.getToken();
    const isCurrent = () => this.queryVersion === version && token === auth.getToken();
    const request = { question, mode: option.mode || 'auto' };
    if (option.workshopCode) request.workshopCode = option.workshopCode;
    if (this.inquiryContext) request.context = this.inquiryContext;
    if (option.area) request.area = option.area;
    if (option.confirmWorkshop) request.confirmWorkshop = true;

    this.setData({ isLoading: true, submittedQuestion: question, ...EMPTY_RESULT });
    try {
      const response = await api.inquire(request);
      if (!isCurrent()) return;
      const result = response.data || {};
      const labels = RESULTS[result.kind] || RESULTS.message;
      this.inquiryContext = result.context || null;
      this.setData({
        isLoading: false,
        resultTitle: labels.title,
        resultSource: labels.source,
        resultText: result.answer || '查询暂未返回结果，请稍后重试。',
        ...(result.quota ? { quotaText: quotaLabel(result.quota) } : {}),
        resultItems: (result.items || []).map(displayItem),
        clarificationOptions: result.options || []
      });
    } catch (error) {
      if (!isCurrent() || error?.staleSession) return;
      const exhausted = error.statusCode === 429 && error.details?.quota;
      this.setData({
        isLoading: false,
        resultTitle: exhausted ? '今日问询次数已用完' : error.statusCode === 403 ? '当前账号没有查询权限' : '暂时无法查询',
        resultText: exhausted ? '请明天再试。' : error.message || '请稍后重试。',
        ...(exhausted ? { quotaText: quotaLabel(exhausted) } : {})
      });
    }
  },

  viewResult(event) {
    const item = this.data.resultItems[Number(event.currentTarget.dataset.index)];
    if (item?.inventoryId) {
      wx.navigateTo({ url: '/pages/detail/detail?id=' + encodeURIComponent(item.inventoryId) });
    } else if (item?.knowledgeUrl) {
      wx.showModal({
        title: item.title,
        content: item.excerpt ? item.excerpt + '\n\n可复制网页地址查看原文。' : '可复制网页地址查看原文。',
        confirmText: '复制地址',
        success: result => {
          if (result.confirm) {
            wx.setClipboardData({ data: config.apiBaseUrl.replace(/\/api\/?$/, '') + item.knowledgeUrl });
          }
        }
      });
    }
  },

  clearInquiry() {
    this.queryVersion = (this.queryVersion || 0) + 1;
    this.inquiryContext = null;
    this.setData({ userQuestion: '', submittedQuestion: '', isLoading: false, ...EMPTY_RESULT });
  },

  clearChatHistory() {
    if (!this.data.isLoading) this.clearInquiry();
  }
});
