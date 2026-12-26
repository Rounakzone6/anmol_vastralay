import { createTRPCReact } from '@trpc/react-query';
import type { AppRouter } from '@backend/routers/index';

export const trpc = createTRPCReact<AppRouter>();

export type Results = import('@trpc/server').inferRouterOutputs<AppRouter>;
export type Inputs = import('@trpc/server').inferRouterInputs<AppRouter>;
export type CatalogCategory = Results['category']['list'][number];
export type PaymentRow = Results['payment']['adminGetPayments'][number];

export type ProductRow = {
  id:string; name:string; kind:string; isActive:boolean;
  category?: {name:string} | null; images:{url:string}[];
  sellingPrice:number; netPrice:number; discountPercent:number;
  variants:{color:string;size?:string|null;stockQty:number}[];
};
