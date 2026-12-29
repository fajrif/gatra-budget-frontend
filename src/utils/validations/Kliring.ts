import { z } from 'zod';
import { formatRupiah } from '@/utils/formatters';

/** Rupiah to whole sen, so the balance check compares integers, not floats. */
const toCents = (value: number) => Math.round(value * 100);

/**
 * Kliring form: the payment date, the amount received, the PPN included in it and
 * the deductions that explain the gap. The rule matches the server:
 * nilai_penerimaan + nilai_ppn + SUM(potongan) must equal the invoice's Nilai Tagihan, compared in sen.
 */
export const makeKliringSchema = (nilai: number, tglTagihan: string) =>
  z
    .object({
      tgl_bayar: z.string().min(1, 'Tanggal bayar wajib diisi'),
      nilai_penerimaan: z.number({ error: 'Nilai penerimaan wajib diisi' }).min(0, 'Nilai penerimaan tidak boleh negatif'),
      nilai_ppn: z.number({ error: 'Nilai PPN wajib diisi' }).min(0, 'Nilai PPN tidak boleh negatif'),
      potongan: z.array(
        z.object({
          deduction_type_id: z.string().min(1, 'Pilih jenis potongan'),
          jumlah: z.number({ error: 'Jumlah wajib diisi' }).positive('Jumlah harus lebih dari 0'),
          keterangan: z.string().optional(),
        }),
      ),
    })
    .superRefine((data, ctx) => {
      if (data.tgl_bayar && tglTagihan && data.tgl_bayar <= tglTagihan) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['tgl_bayar'], message: 'Tanggal bayar harus setelah tanggal tagihan' });
      }
      const potonganCents = data.potongan.reduce((sum, p) => sum + toCents(p.jumlah), 0);
      const gap = toCents(nilai) - toCents(data.nilai_penerimaan) - toCents(data.nilai_ppn) - potonganCents;
      if (gap > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['potongan'],
          message: `Selisih ${formatRupiah(gap / 100)} belum dijelaskan potongan`,
        });
      } else if (gap < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['potongan'],
          message: `Potongan melebihi selisih sebesar ${formatRupiah(-gap / 100)}`,
        });
      }
    });

export type KliringFormValues = z.infer<ReturnType<typeof makeKliringSchema>>;

/** Sen still unexplained: Nilai Tagihan minus received amount, PPN and deductions. */
export const kliringGapCents = (nilai: number, penerimaan: number, ppn: number, potongan: { jumlah: number }[]) =>
  toCents(nilai) - toCents(penerimaan || 0) - toCents(ppn || 0) - potongan.reduce((sum, p) => sum + toCents(p.jumlah || 0), 0);

export { toCents };
