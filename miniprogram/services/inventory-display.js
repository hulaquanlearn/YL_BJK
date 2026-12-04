const usesTextPartLocation = workshopCode => workshopCode === 'qu_making';
const textPartLocation = part => String(part?.locationNote ?? '').trim();
const inventoryWorkshops = [
  { code: 'raw_grain', name: '原粮车间' },
  { code: 'qu_making', name: '制曲车间' },
  { code: 'brewing', name: '酿酒车间' }
];

const inventoryWorkshopName = code => inventoryWorkshops.find(item => item.code === code)?.name || '';
const hasInventoryWorkshop = code => Boolean(inventoryWorkshopName(code));

function assignedInventoryWorkshop(auth) {
  const user = auth.getUser?.();
  const code = hasInventoryWorkshop(user?.role) ? user.role
    : user?.staffWorkshopCode || auth.userWorkshopCode?.() || user?.workshopCode;
  return hasInventoryWorkshop(code) ? code : '';
}

function canBrowseWorkshops(auth) {
  const user = auth.getUser?.();
  return Boolean(auth.isAdmin?.() || user?.role === 'admin' || hasInventoryWorkshop(user?.role)
    || (user?.role === 'viewer' && ['group_leader', 'shift_leader'].includes(user.staffPosition)));
}

function inventoryWorkshop(auth, requested, fallback = 'raw_grain') {
  const own = assignedInventoryWorkshop(auth);
  if (!canBrowseWorkshops(auth)) return own;
  return hasInventoryWorkshop(requested) ? requested : own || fallback;
}

function inventoryOperationWorkshop(auth, requested, fallback = '') {
  if (!(auth.isAdmin?.() || auth.getUser?.()?.role === 'admin')) return assignedInventoryWorkshop(auth);
  return hasInventoryWorkshop(requested) ? requested : fallback;
}

module.exports = { usesTextPartLocation, textPartLocation, inventoryWorkshops, inventoryWorkshop, inventoryWorkshopName, inventoryOperationWorkshop, assignedInventoryWorkshop, canBrowseWorkshops };
