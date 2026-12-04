'use strict';

const { createUsage } = require('./knowledge-usage');
const { ApiError } = require('./utils');
const { workshopForRole } = require('./workshop-scope');

function requireInquiryAccount(user) {
  if (!user) throw new ApiError(401, '请先登录');
  const allowedRole = user.role === 'admin' || user.role === 'viewer' || workshopForRole(user.role);
  if (!allowedRole || !/^[1-9]\d*$/.test(String(user.id))) throw new ApiError(403, '当前账号无法使用智能问询');
}

function createInquiryUsage(root, { now } = {}) {
  return createUsage(root, {
    now, authorize: requireInquiryAccount, name: '智能问询',
    isUnlimited: user => user.role === 'admin' || user.inquiryUnlimited === true,
    shouldCount: answer => ['inventory', 'knowledge', 'maintenance'].includes(answer.kind),
    exhaustionDetails: quota => ({ quota })
  });
}

module.exports = { createInquiryUsage, requireInquiryAccount };
