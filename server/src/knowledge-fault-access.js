'use strict';

const { canWriteWorkshop, WORKSHOPS } = require('./workshop-scope');

function isKnowledgeTechnician(user) {
  return user?.role === 'viewer' &&
    WORKSHOPS.some(workshop => workshop.code === user.staffWorkshopCode) &&
    ['maintenance', 'manufacturer_maintenance'].includes(user.staffPosition);
}

function canMaintainFaults(user, workshopCode) {
  return canWriteWorkshop(user, workshopCode) ||
    (isKnowledgeTechnician(user) && user.staffWorkshopCode === workshopCode);
}

function canEditFault(row, user) {
  return row.entryType === 'fault' && row.category !== '备件资料' &&
    canMaintainFaults(user, row.workshopCode || 'raw_grain');
}

function isOwnWorkshopFaultReader(user) {
  return isKnowledgeTechnician(user) && user.staffWorkshopCode === 'raw_grain';
}

module.exports = { isKnowledgeTechnician, canMaintainFaults, canEditFault, isOwnWorkshopFaultReader };
