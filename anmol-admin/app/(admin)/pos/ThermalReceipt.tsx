import type { Register } from './useRegister';

export function ThermalReceipt({
  completedReceipt,
}: Pick<Register, 'completedReceipt'>) {
  return (
    <>
      {completedReceipt && (
        <div
          id="printable-pos-receipt"
          className="hidden print:block font-mono text-black text-xs p-2 w-[76mm]"
        >
          <div className="text-center font-bold text-sm">ANMOL VASTRALAY</div>
          {completedReceipt.status === 'ESTIMATE' && <div className="text-center font-bold">ESTIMATE · UNPAID</div>}
          <div className="text-center text-[9px] text-gray-600">
            {process.env.NEXT_PUBLIC_STORE_ADDRESS}
          </div>
          <div className="text-center text-[9px] mb-2">
            {process.env.NEXT_PUBLIC_STORE_GSTIN &&
              'GSTIN ' + process.env.NEXT_PUBLIC_STORE_GSTIN}
          </div>

          <div className="border-t border-b border-dashed border-black py-1 my-1 text-[10px]">
            <div className="flex justify-between">
              <span>
                {completedReceipt.status === 'ESTIMATE' ? 'Estimate' : 'Bill'}: #
                {completedReceipt.invoiceNumber}
              </span>
              <span>
                {new Date(completedReceipt.createdAt).toLocaleDateString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Customer: {completedReceipt.customerName}</span>
              <span>
                {new Date(completedReceipt.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          </div>

          <div className="py-1 border-b border-dashed border-black space-y-1 text-[10px]">
            {completedReceipt.items.map((it, idx) => (
              <div key={idx} className="flex justify-between">
                <div className="pr-1 flex-1 truncate">
                  {it.name}{' '}
                  {it.color || it.size
                    ? `(${it.color || ''} ${it.size || ''})`
                    : ''}
                  <div className="text-[9px] text-gray-500">
                    {it.quantity} x {it.price}
                  </div>
                </div>
                <div className="font-bold shrink-0">
                  ₹{(it.quantity * it.price).toFixed(2)}
                </div>
              </div>
            ))}
          </div>

          <div className="py-1 text-[10px] space-y-0.5">
            <div className="flex justify-between">
              <span>Subtotal:</span>
              <span>₹{completedReceipt.subtotal?.toFixed(2)}</span>
            </div>
            {completedReceipt.discountAmount > 0 && (
              <div className="flex justify-between">
                <span>Discount:</span>
                <span>-₹{completedReceipt.discountAmount.toFixed(2)}</span>
              </div>
            )}
            {completedReceipt.taxAmount > 0 && (
              <div className="flex justify-between">
                <span>GST:</span>
                <span>+₹{completedReceipt.taxAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-xs border-t border-black pt-1">
              <span>NET TOTAL:</span>
              <span>₹{completedReceipt.totalAmount?.toFixed(2)}</span>
            </div>
            {completedReceipt.status === 'ESTIMATE' ? (
              <div className="flex justify-between text-[9px] font-bold">
                <span>Status:</span>
                <span>UNPAID ESTIMATE</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between text-[9px]">
                  <span>Paid Mode:</span>
                  <span>{completedReceipt.paymentMethod}</span>
                </div>
                {completedReceipt.paymentMethod === 'CASH' &&
                  completedReceipt.changeDue > 0 && (
                    <div className="flex justify-between text-[9px]">
                      <span>Change Returned:</span>
                      <span>₹{completedReceipt.changeDue.toFixed(2)}</span>
                    </div>
                  )}
              </>
            )}
          </div>

          <div className="text-center text-[9px] border-t border-dashed border-black pt-2 mt-2">
            🙏 Thank You! Visit Again 🙏
          </div>
        </div>
      )}
    </>
  );
}
