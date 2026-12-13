import { z } from 'zod';

export const StaffList = z
  .object({
    page: z.number().int().min(1).max(100000),
    search: z.string().trim().max(150).default(''),
    reviewOnly: z.boolean().optional(),
  })
  .optional();

export type StaffListInput = z.infer<typeof StaffList>;

export function pageOptions(input: StaffListInput): {
  skip?: number;
  take?: number;
} {
  // Old dashboard clients still consume the full array. Lists request one lookahead row.
  return input ? { skip: (input.page - 1) * 25, take: 26 } : {};
}
