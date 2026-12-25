import { z } from 'zod';

export const deductionTypeSchema = z.object({
  nama: z.string().trim().min(1, 'Nama potongan wajib diisi'),
  deskripsi: z.string().optional(),
});

export type DeductionTypeFormData = z.infer<typeof deductionTypeSchema>;
