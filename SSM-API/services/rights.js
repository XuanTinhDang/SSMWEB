// Rights of the group of the user on the buttons of frmMain (SystemPermission), as Untils.PermissionForm and
// CodeUnit.HideAccordionElements: IsVisible shows the page, IsInsert / IsUpdate / IsDelete / IsPrint enable its buttons.
// ADMIN groups have every right (ADMIN_GROUPS).
const repo = require('../repositories');
const { adminGroups } = require('../config/appConfig');
const { RIBBON_ITEMS, FLAGS } = require('./ribbon');
const { AppError } = require('../lib/errors');

const isAdmin = (user) => adminGroups.test(String(user?.groupUser || ''));

// { ObjectName: { IsVisible, ... } } of the group, read once per request.
async function rightsOf(req) {
  if (!req.rights) {
    if (isAdmin(req.user)) {
      req.rights = Object.fromEntries([...RIBBON_ITEMS.keys()].map((name) => [name, Object.fromEntries(FLAGS.map((f) => [f, 1]))]));
    } else {
      const rows = await repo.groupPermissions(req.ctx, req.user.groupUser || '');
      req.rights = Object.fromEntries(rows.map((r) => [String(r.ObjectName || '').trim(), Object.fromEntries(FLAGS.map((f) => [f, Number(r[f]) ? 1 : 0]))]));
    }
  }
  return req.rights;
}

// Menu of the user: the buttons the group sees, with their rights.
async function menuRights(req) {
  const rights = await rightsOf(req);
  const visible = Object.keys(rights).filter((name) => rights[name].IsVisible);
  return { groupUser: req.user.groupUser || '', visible, rights: Object.fromEntries(visible.map((n) => [n, rights[n]])) };
}

// The page must be visible for the group; flag (IsInsert...) for the writes.
async function requireRight(req, perm, flag = 'IsVisible', action = 'dùng chức năng này') {
  const rights = await rightsOf(req);
  const r = rights[perm];
  if (!r?.IsVisible || (flag !== 'IsVisible' && !r[flag])) {
    throw new AppError(403, `Nhóm ${req.user.groupUser || ''} không có quyền ${action}`);
  }
}

module.exports = { isAdmin, rightsOf, menuRights, requireRight };
