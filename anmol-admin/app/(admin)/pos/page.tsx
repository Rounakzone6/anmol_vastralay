'use client';
import { useRegister } from './useRegister';
import { CounterHeader } from './CounterHeader';
import { Catalog } from './Catalog';
import { Basket } from './Basket';
import { Tender } from './Tender';
import { Variants } from './Variants';
import { ParkedBills } from './ParkedBills';
import { BillHistory } from './BillHistory';
import { ShiftReport } from './ShiftReport';
import { ReceiptPreview } from './ReceiptPreview';
import { ThermalReceipt } from './ThermalReceipt';
export default function POSPage() {
  const register = useRegister();
  return (
    <div className="pos-terminal min-h-screen flex flex-col bg-slate-950 text-slate-100 font-sans selection:bg-amber-500/30 ">
      <CounterHeader {...register} />
      <a
        className="xl:hidden sticky top-16 lg:top-0 z-20 bg-amber-300 text-slate-950 p-3 text-center font-bold print:hidden"
        href="#bill"
      >
        View bill · {register.cart.reduce((n, item) => n + item.quantity, 0)}{' '}
        items · ₹{register.grandTotal.toFixed(2)}
      </a>
      <div
        inert={register.createOrder.isPending}
        className="flex flex-col xl:flex-row print:hidden"
      >
        <Catalog {...register} />
        <section
          tabIndex={-1}
          id="bill"
          className="w-full xl:w-[440px] flex flex-col bg-slate-900 shrink-0"
        >
          <Basket {...register} />
          <Tender {...register} />
        </section>
      </div>
      <Variants {...register} />
      <ParkedBills {...register} />
      <BillHistory {...register} />
      <ShiftReport {...register} />
      <ReceiptPreview {...register} />
      <ThermalReceipt {...register} />
    </div>
  );
}
