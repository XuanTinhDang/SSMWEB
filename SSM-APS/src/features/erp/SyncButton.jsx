import { useState } from 'react';
import Icon from '../../components/icons';
import { ConfirmDialog, useToast } from '../../components/ui';
import { fmtDateTime, fmtInt } from '../../components/format';

// "Sync Item" / "Sync": copies the data of the ERP into SSM, after a confirmation (it replaces what SSM holds).
export default function SyncButton({ label, what, sync, onDone, disabled }) {
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" className="ui-btn" onClick={() => setAsking(true)} disabled={disabled}
        title={disabled ? 'Nhóm của bạn không có quyền sửa chức năng này' : undefined}>
        <Icon name="sync" size={16} />{label}
      </button>
      {asking && (
        <ConfirmDialog title={label} confirmText="Đồng bộ"
          message={`Lấy lại ${what} từ ERP và ghi đè dữ liệu SSM đang có. Tiếp tục?`}
          onClose={() => setAsking(false)}
          onConfirm={async () => {
            try {
              const result = await sync();
              toast(`Đã đồng bộ ${fmtInt(result.count)} dòng lúc ${fmtDateTime(result.syncDate)}`);
              setAsking(false);
              onDone?.();
            } catch (err) {
              toast(err.message, 'danger');
            }
          }} />
      )}
    </>
  );
}
