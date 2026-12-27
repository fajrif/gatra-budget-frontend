import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CalendarRange, FileSpreadsheet, MessagesSquare, type LucideIcon } from 'lucide-react';
import { aiApi } from '@/api/ai';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { AiUsage, AiUsageDay } from '@/types';
import { formatDate, formatNumber } from '@/utils/formatters';
import { getErrorMessage } from '@/utils/getErrorMessage';

// Not cached for long: opening the profile again after chatting shows the new numbers.
const AI_USAGE_KEY = ['aiUsage'] as const;

const DAY_MS = 86_400_000;
const TABLE_DAYS = 7;

/** `day` (YYYY-MM-DD) moved back by `days`. */
const daysBefore = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) - days * DAY_MS).toISOString().slice(0, 10);

const emptyDay = (day: string): AiUsageDay => ({
  day,
  requests: 0,
  counted_tokens: 0,
  input_tokens: 0,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
  output_tokens: 0,
});

/** Every one of the last `count` days up to today, newest first; a day without use is zero. */
const lastDays = (usage: AiUsage, count: number): AiUsageDay[] =>
  Array.from({ length: count }, (_, ago) => {
    const day = daysBefore(usage.today, ago);
    return usage.days.find((d) => d.day === day) ?? emptyDay(day);
  });

const totalSince = (usage: AiUsage, count: number) => {
  const first = daysBefore(usage.today, count - 1);
  const days = usage.days.filter((d) => d.day >= first);
  return {
    tokens: days.reduce((sum, d) => sum + d.counted_tokens, 0),
    requests: days.reduce((sum, d) => sum + d.requests, 0),
  };
};

const Item = ({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) => (
  <div className="flex items-start gap-3 py-2.5">
    <dt className="flex w-64 flex-shrink-0 items-center gap-2 text-sm text-slate-500">
      <Icon className="h-4 w-4 text-slate-400" aria-hidden />
      {label}
    </dt>
    <dd className="text-sm font-medium text-slate-900">{children}</dd>
  </div>
);

const Quota = ({ usage }: { usage: AiUsage }) => {
  const limit = usage.daily_limit;
  const used = usage.used_today;
  if (limit === 0) {
    return (
      <div>
        <p className="text-xs text-slate-500">Token hari ini</p>
        <p className="mt-1 text-base font-medium text-slate-900">
          {formatNumber(used)} <span className="font-normal text-slate-500">token, tanpa batas harian</span>
        </p>
      </div>
    );
  }
  const percent = Math.min(100, (used / limit) * 100);
  const usedUp = used >= limit;
  const bar = usedUp ? 'bg-red-500' : percent >= 80 ? 'bg-amber-500' : 'bg-blue-600';
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-xs text-slate-500">Kuota token hari ini</p>
        <p className="text-xs text-slate-500">Terisi lagi pukul 00.00 WIB</p>
      </div>
      <p className="mt-1 text-base font-medium text-slate-900">
        {formatNumber(used)}{' '}
        <span className="font-normal text-slate-500">
          dari {formatNumber(limit)} token ({percent.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%)
        </span>
      </p>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-label="Kuota token hari ini"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
      >
        <div className={`h-full rounded-full ${bar}`} style={{ width: `${percent}%` }} />
      </div>
      {usedUp && (
        <p className="mt-2 text-sm text-red-700">
          Kuota hari ini sudah habis. AI Assistant bisa dipakai lagi besok mulai pukul 00.00 WIB.
        </p>
      )}
    </div>
  );
};

const UsageDetails = ({ usage }: { usage: AiUsage }) => {
  const week = totalSince(usage, 7);
  const month = totalSince(usage, 30);
  return (
    <div className="space-y-6">
      <Quota usage={usage} />

      <dl className="divide-y divide-slate-100 border-y border-slate-100">
        <Item icon={CalendarDays} label="7 hari terakhir">
          {formatNumber(week.tokens)} token dari {formatNumber(week.requests)} permintaan
        </Item>
        <Item icon={CalendarRange} label="30 hari terakhir">
          {formatNumber(month.tokens)} token dari {formatNumber(month.requests)} permintaan
        </Item>
        <Item icon={MessagesSquare} label="Riwayat percakapan">
          Dihapus otomatis setelah {usage.chat_retention_days} hari tidak dipakai
        </Item>
        <Item icon={FileSpreadsheet} label="File lampiran dan hasil konversi">
          Bisa dipakai dan diunduh selama {usage.file_ttl_days} hari
        </Item>
      </dl>

      <div>
        <p className="mb-2 text-xs text-slate-500">Rincian {TABLE_DAYS} hari terakhir</p>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              <th className="py-2 font-medium">Tanggal</th>
              <th className="py-2 text-right font-medium">Permintaan</th>
              <th className="py-2 text-right font-medium">Token</th>
            </tr>
          </thead>
          <tbody>
            {lastDays(usage, TABLE_DAYS).map((day) => (
              <tr key={day.day} className="border-b border-slate-100 last:border-0">
                <td className="py-2 text-slate-700">
                  {day.day === usage.today ? 'Hari ini' : formatDate(`${day.day}T00:00:00`, 'EEEE, d MMM yyyy')}
                </td>
                <td className="py-2 text-right tabular-nums text-slate-700">
                  {day.requests ? formatNumber(day.requests) : '-'}
                </td>
                <td className="py-2 text-right tabular-nums font-medium text-slate-900">
                  {day.counted_tokens ? formatNumber(day.counted_tokens) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        Yang dihitung ke kuota adalah token input, penulisan cache, dan output; token yang dibaca ulang dari
        cache tidak dihitung. Satu pesan bisa memerlukan beberapa permintaan ke AI, misalnya saat AI mengambil
        data atau membaca file.
      </p>
    </div>
  );
};

/** The signed-in user's AI token use and daily quota, on the profile page. */
const AiUsageCard = () => {
  const { data: usage, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: AI_USAGE_KEY,
    queryFn: aiApi.getUsage,
  });

  return (
    <Card className="border-none shadow-lg">
      <CardHeader className="border-b border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xl">Pemakaian AI Assistant</CardTitle>
          {usage && (
            <span className="text-sm text-slate-500">{formatDate(`${usage.today}T00:00:00`, 'EEEE, d MMMM yyyy')}</span>
          )}
        </div>
      </CardHeader>
      <CardContent className="pt-6">
        {isLoading ? (
          <div className="py-8 text-center text-sm text-slate-500">Memuat pemakaian AI...</div>
        ) : isError || !usage ? (
          <div className="flex flex-col items-start gap-3 py-2">
            <p className="text-sm text-slate-600">
              Pemakaian AI belum bisa dimuat. {getErrorMessage(error, 'Layanan AI tidak terjangkau.')}
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
              Muat ulang
            </Button>
          </div>
        ) : (
          <UsageDetails usage={usage} />
        )}
      </CardContent>
    </Card>
  );
};

export default AiUsageCard;
