import React, { useEffect, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deductionTypesAPI, invoicesAPI } from '@/api/endpoints';
import { useForm, Controller, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CurrencyInput } from '@/components/ui/CurrencyInput';
import Select from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { formatRupiah, formatDate } from '@/utils/formatters';
import { kliringGapCents, makeKliringSchema, toCents, type KliringFormValues } from '@/utils/validations/Kliring';
import { inclusivePPN, PPN_THRESHOLD } from '@/utils/ppn';
import { cn } from '@/lib/utils';
import { Plus, Trash2, Save, Loader2 } from 'lucide-react';
import type { Invoice } from '@/types';

export interface KliringInvoiceDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Invoice being cleared. Already-cleared invoices reopen with their data (Ubah Kliring). */
  invoice: Invoice | null;
  /** Called with `shouldRefresh` after a successful save. */
  onFinish: (shouldRefresh: boolean) => void;
}

/** Rupiah amount of a sen gap, for prefilling a new deduction row. */
const gapAsRupiah = (cents: number) => (cents > 0 ? cents / 100 : 0);

/** A new clearing of a bill below Rp 10 juta starts with its PPN already split off. */
const toFormValues = (invoice: Invoice | null): KliringFormValues => {
  const cleared = invoice?.status === 'Kliring';
  const nilai = invoice?.nilai ?? 0;
  const ppn = cleared ? (invoice?.nilai_ppn ?? 0) : inclusivePPN(nilai);
  return {
  tgl_bayar: invoice?.tgl_bayar ?? '',
  nilai_penerimaan: invoice?.nilai_penerimaan ?? (toCents(nilai) - toCents(ppn)) / 100,
  nilai_ppn: ppn,
  potongan: (invoice?.deductions ?? []).map((d) => ({
    deduction_type_id: d.deduction_type_id,
    jumlah: d.jumlah,
    keterangan: d.keterangan ?? '',
  })),
  };
};

const KliringInvoiceDialog = ({ isOpen, onClose, invoice, onFinish }: KliringInvoiceDialogProps) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const nilai = invoice?.nilai ?? 0;
  const tglTagihan = invoice?.tgl_tagihan ?? '';

  const { data: deductionTypesData } = useQuery({
    queryKey: ['deduction-types-all'],
    queryFn: () => deductionTypesAPI.getAll({ all: true }),
    select: (res) => res.data?.deduction_types ?? [],
    enabled: isOpen,
  });
  const deductionOptions = (deductionTypesData ?? []).map((d) => ({ value: d.id, label: d.nama }));

  const schema = useMemo(() => makeKliringSchema(nilai, tglTagihan), [nilai, tglTagihan]);

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<KliringFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(invoice),
  });

  useEffect(() => {
    if (isOpen) reset(toFormValues(invoice));
  }, [isOpen, invoice, reset]);

  const { fields, append, remove } = useFieldArray({ control, name: 'potongan' });

  const penerimaan = useWatch({ control, name: 'nilai_penerimaan' });
  const ppn = useWatch({ control, name: 'nilai_ppn' });
  const potongan = useWatch({ control, name: 'potongan' });
  const gap = kliringGapCents(nilai, Number(penerimaan) || 0, Number(ppn) || 0, potongan ?? []);
  // The PPN field only exists for bills the client pays with PPN included.
  const hasPPN = nilai > 0 && nilai < PPN_THRESHOLD;
  const totalPotongan = (potongan ?? []).reduce((sum, p) => sum + toCents(Number(p.jumlah) || 0), 0) / 100;
  const balanced = gap === 0;

  const saveMutation = useMutation({
    mutationFn: (data: KliringFormValues) => {
      if (!invoice) throw new Error('Invoice tidak dipilih');
      return invoicesAPI.kliring(invoice.id, {
        tgl_bayar: data.tgl_bayar,
        nilai_penerimaan: data.nilai_penerimaan,
        nilai_ppn: data.nilai_ppn,
        potongan: data.potongan.map((p) => ({
          deduction_type_id: p.deduction_type_id,
          jumlah: p.jumlah,
          keterangan: p.keterangan || undefined,
        })),
      });
    },
    onSuccess: () => {
      toast({
        title: 'Success',
        description: invoice?.status === 'Kliring' ? 'Kliring invoice berhasil diperbarui.' : 'Invoice berhasil dikliring.',
        variant: 'success',
      });
      // Clearing changes invoice lists, project totals, reports and the forecast.
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['project-financial-summary'] });
      queryClient.invalidateQueries({ queryKey: ['reports'] });
      queryClient.invalidateQueries({ queryKey: ['forecast-invoices'] });
      onFinish(true);
    },
    onError: (err) => {
      toast({
        title: 'Error',
        description: getErrorMessage(err, 'Gagal menyimpan kliring.'),
        variant: 'destructive',
      });
    },
  });

  const addPotongan = () => {
    // Prefill the remaining gap so the balance is one edit away.
    append({ deduction_type_id: '', jumlah: gapAsRupiah(gap), keterangan: '' });
  };

  const statusLine = gap === 0
    ? { text: 'Seimbang', className: 'text-green-700' }
    : gap > 0
      ? { text: `Belum dijelaskan ${formatRupiah(gap / 100)}`, className: 'text-red-600' }
      : { text: `Melebihi selisih ${formatRupiah(-gap / 100)}`, className: 'text-red-600' };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{invoice?.status === 'Kliring' ? 'Ubah Kliring' : 'Kliring Invoice'}</DialogTitle>
        </DialogHeader>

        <div className="rounded-md bg-slate-50 border border-slate-200 px-4 py-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <p>
              <span className="text-slate-500">No. Invoice</span>{' '}
              <span className="font-medium text-slate-900">{invoice?.no_invoice}</span>
            </p>
            <p>
              <span className="text-slate-500">Tgl Tagihan</span>{' '}
              <span className="font-medium">{invoice ? formatDate(invoice.tgl_tagihan) : '-'}</span>
            </p>
          </div>
          <p className="mt-1 truncate text-slate-600">{invoice?.nama_invoice}</p>
          <p className="mt-2">
            <span className="text-slate-500">Nilai Tagihan</span>{' '}
            <span className="font-semibold text-slate-900">{formatRupiah(nilai)}</span>
          </p>
        </div>

        <form onSubmit={handleSubmit((data) => saveMutation.mutate(data))} className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Tanggal Bayar</Label>
              <Input type="date" {...register('tgl_bayar')} className="mt-1" />
              {errors.tgl_bayar && <p className="text-red-500 text-xs mt-1">{errors.tgl_bayar.message}</p>}
            </div>
            <div>
              <Label>{hasPPN ? 'Nilai Penerimaan (tanpa PPN)' : 'Nilai Penerimaan'}</Label>
              <CurrencyInput control={control} name="nilai_penerimaan" placeholder="Rp 0" className="mt-1" />
              {errors.nilai_penerimaan && (
                <p className="text-red-500 text-xs mt-1">{errors.nilai_penerimaan.message}</p>
              )}
            </div>
            {hasPPN && (
              <div className="col-start-2">
                <Label>Nilai PPN</Label>
                <CurrencyInput control={control} name="nilai_ppn" placeholder="Rp 0" className="mt-1" />
                <p className="text-xs text-slate-500 mt-1">
                  PPN 11% dalam tagihan: {formatRupiah(inclusivePPN(nilai))}. Disetor Gatra ke kantor pajak.
                </p>
                {errors.nilai_ppn && <p className="text-red-500 text-xs mt-1">{errors.nilai_ppn.message}</p>}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Potongan</Label>
              <Button type="button" variant="outline" size="sm" onClick={addPotongan}>
                <Plus className="w-4 h-4 mr-1" />
                Tambah Potongan
              </Button>
            </div>

            {fields.length === 0 ? (
              <p className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-md px-3 py-3">
                Belum ada potongan. Isi nilai penerimaan, lalu tambahkan potongan (PPh Badan, Denda, dst.) sampai selisih nol.
              </p>
            ) : (
              <div className="space-y-2">
                {fields.map((field, index) => (
                  <div key={field.id} className="grid grid-cols-12 gap-2 items-start">
                    <div className="col-span-4">
                      <Controller
                        name={`potongan.${index}.deduction_type_id`}
                        control={control}
                        render={({ field: f }) => (
                          <Select
                            options={deductionOptions}
                            value={f.value}
                            onChange={f.onChange}
                            placeholder="Pilih jenis..."
                            clearable={false}
                            error={!!errors.potongan?.[index]?.deduction_type_id}
                          />
                        )}
                      />
                    </div>
                    <div className="col-span-3">
                      <CurrencyInput control={control} name={`potongan.${index}.jumlah`} placeholder="Rp 0" />
                    </div>
                    <div className="col-span-4">
                      <Input {...register(`potongan.${index}.keterangan`)} placeholder="Keterangan (opsional)" />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="col-span-1 text-red-500 hover:text-red-700"
                      onClick={() => remove(index)}
                      aria-label="Hapus potongan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {errors.potongan?.root?.message && (
              <p className="text-red-500 text-xs">{errors.potongan.root.message}</p>
            )}
          </div>

          <div className="rounded-md border border-slate-200 px-4 py-3 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Nilai Tagihan</span>
              <span>{formatRupiah(nilai)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Nilai Penerimaan</span>
              <span>{formatRupiah(Number(penerimaan) || 0)}</span>
            </div>
            {hasPPN && (
              <div className="flex justify-between">
                <span className="text-slate-500">Nilai PPN</span>
                <span>{formatRupiah(Number(ppn) || 0)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">Total Potongan</span>
              <span>{formatRupiah(totalPotongan)}</span>
            </div>
            <div className={cn('flex justify-between border-t border-slate-200 pt-1 font-medium', statusLine.className)}>
              <span>Selisih</span>
              <span>{statusLine.text}</span>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button
              type="submit"
              disabled={saveMutation.isPending || !balanced}
              className="bg-green-600 hover:bg-green-700"
            >
              {saveMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  Simpan
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default KliringInvoiceDialog;
