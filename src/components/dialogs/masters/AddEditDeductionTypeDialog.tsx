import React, { useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { deductionTypesAPI } from '@/api/endpoints';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { deductionTypeSchema } from '@/utils/validations/DeductionType';
import { useToast } from '@/components/ui/use-toast';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { Save, Loader2 } from 'lucide-react';
import type { z } from 'zod';
import type { DeductionType } from '@/types';

export type DeductionTypeFormValues = z.infer<typeof deductionTypeSchema>;

export interface AddEditDeductionTypeDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Deduction type to edit; undefined when creating. */
  editingItem?: DeductionType;
  /** Called with `shouldRefresh` after successful save. */
  onFinish: (shouldRefresh: boolean) => void;
}

/** Go's `omitempty` nullable strings arrive as `null`; the form wants ''. */
const toFormValues = (deductionType?: DeductionType): DeductionTypeFormValues => ({
  nama: deductionType?.nama ?? '',
  deskripsi: deductionType?.deskripsi ?? '',
});

const AddEditDeductionTypeDialog = ({ isOpen, onClose, editingItem, onFinish }: AddEditDeductionTypeDialogProps) => {
  const { toast } = useToast();

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<DeductionTypeFormValues>({
    resolver: zodResolver(deductionTypeSchema),
    defaultValues: toFormValues(editingItem),
  });

  useEffect(() => {
    reset(toFormValues(editingItem));
  }, [editingItem, reset]);

  const saveMutation = useMutation({
    mutationFn: (data: DeductionTypeFormValues) =>
      editingItem?.id ? deductionTypesAPI.update(editingItem.id, data) : deductionTypesAPI.create(data),
    onSuccess: () => {
      toast({
        title: 'Success',
        description: `Potongan ${editingItem ? 'berhasil diperbarui' : 'berhasil ditambahkan'}.`,
        variant: 'success',
      });
      onFinish(true);
    },
    onError: (err) => {
      toast({
        title: 'Error',
        description: getErrorMessage(err, 'Gagal menyimpan potongan.'),
        variant: 'destructive',
      });
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{editingItem ? 'Ubah Master Potongan' : 'Tambah Master Potongan'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit((data) => saveMutation.mutate(data))} className="space-y-4">
          <div>
            <Label>Nama Potongan</Label>
            <Input {...register('nama')} placeholder="PPh Badan" className="mt-1" />
            {errors.nama && <p className="text-red-500 text-xs mt-1">{errors.nama.message}</p>}
          </div>
          <div>
            <Label>Deskripsi</Label>
            <Input {...register('deskripsi')} placeholder="Pajak penghasilan badan yang dipotong pemberi kerja" className="mt-1" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button
              type="submit"
              disabled={saveMutation.isPending}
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

export default AddEditDeductionTypeDialog;
