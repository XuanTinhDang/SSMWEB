// Errors sent to the pages: { success: false, error, field }.
class AppError extends Error {
  constructor(status, message, field) {
    super(message);
    this.status = status;
    if (field) this.field = field;
  }
}

// SQL Server errors that mean "this factory database does not have it": the page shows what is missing instead of
// "Lỗi hệ thống". 2812 = procedure not found, 208 = table / view not found, 207 = column not found.
function fromSqlError(err) {
  if (err instanceof AppError) return err;
  const n = Number(err?.number ?? err?.originalError?.info?.number);
  const msg = String(err?.message || '');
  if (n === 2812) {
    const name = /'([^']+)'/.exec(msg)?.[1] || '';
    return new AppError(501, `CSDL nhà máy chưa có thủ tục ${name} (xem SSM-API/sql)`);
  }
  if (n === 208) {
    const name = /'([^']+)'/.exec(msg)?.[1] || '';
    return new AppError(501, `CSDL nhà máy chưa có bảng ${name}`);
  }
  // RAISERROR of a procedure (sql/usp_SSMWeb.sql before its query is written): its message as it is.
  if (n === 50000) return new AppError(501, msg);
  if (n === 207) {
    const name = /'([^']+)'/.exec(msg)?.[1] || '';
    return new AppError(501, `CSDL nhà máy không có cột ${name}`);
  }
  if (err?.code === 'ESOCKET' || err?.code === 'ETIMEOUT' || err?.code === 'ELOGIN') {
    return new AppError(503, err.code === 'ELOGIN' ? 'Không đăng nhập được CSDL của nhà máy' : 'Không kết nối được CSDL của nhà máy (kiểm tra VPN / mạng tới máy chủ nhà máy)');
  }
  return err;
}

module.exports = { AppError, fromSqlError };
