import { api } from '../../api/client';

// SSMIConnectData of the desktop: factories the SSM database connects to (usp_SSMGetListFactoryConnect: PlantId,
// PlantName, Groups), then frmLogin (SystemUserCtrl.CheckUserLoginIsValidate) on the database of that factory.
export const getFactories = () => api('/factories');
export const login = (factory, username, password) => api('/auth/login', { method: 'POST', body: { factory, username, password } });
export const getHealth = () => api('/health');
