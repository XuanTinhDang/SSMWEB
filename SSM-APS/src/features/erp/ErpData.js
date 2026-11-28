import { api } from '../../api/client';

// ERP data copied into SSM ("Sync Item" / "Sync" buttons of frmSSMItem and frmSSMRecipe).
export const listItems = (query) => api('/erp/items', { query }); // { rows, total, page, pageSize }
export const syncItems = () => api('/erp/items/sync', { method: 'POST' });
export const listRecipes = (query) => api('/erp/recipes', { query });
export const getRecipe = (code, version) => api(`/erp/recipes/${encodeURIComponent(code)}/${version}`); // { rm, packing }
export const syncRecipes = () => api('/erp/recipes/sync', { method: 'POST' });
export const listOrders = (query) => api('/erp/orders', { query });
export const syncOrders = () => api('/erp/orders/sync', { method: 'POST' });

export const ITEM_TYPES = [
  { value: 'RM', label: 'Nguyên liệu', tone: 'info' },
  { value: 'FG', label: 'Thành phẩm', tone: 'success' },
  { value: 'PK', label: 'Bao bì', tone: 'violet' }
];
export const ORDER_STATUS = [
  { value: 'P', label: 'Kế hoạch', tone: 'neutral' },
  { value: 'R', label: 'Đã phát hành', tone: 'info' },
  { value: 'L', label: 'Đã đóng', tone: 'success' },
  { value: 'C', label: 'Đã hủy', tone: 'violet' }
];
