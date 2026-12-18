'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, Loader2, Wallet as WalletIcon } from 'lucide-react';
import type { PayoutDTO, TransactionDTO, WalletDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { formatRupiah, timeAgo } from '@/lib/utils';
import { useAuth, useToast } from '@/components/providers';
import { PageContainer, PageHeader } from '@/components/widgets';
import { Button, Card, EmptyState, Input } from '@/components/ui';

const TOPUP_PRESETS = [25_000, 50_000, 100_000, 250_000, 500_000];

export default function WalletPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [wallet, setWallet] = React.useState<WalletDTO | null>(null);
  const [transactions, setTransactions] = React.useState<TransactionDTO[]>([]);
  const [payouts, setPayouts] = React.useState<PayoutDTO[]>([]);
  const [customAmount, setCustomAmount] = React.useState('');
  const [provider, setProvider] = React.useState<'midtrans' | 'xendit' | 'stripe'>('midtrans');
  const [loading, setLoading] = React.useState(true);
  const [toppingUp, setToppingUp] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [walletData, txPage, payoutList] = await Promise.all([
        api.getWallet(),
        api.getTransactions(),
        api.getPayouts(),
      ]);
      setWallet(walletData);
      setTransactions(txPage.items);
      setPayouts(payoutList);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal memuat dompet', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    void load();
  }, [authLoading, user, load]);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('topup') === 'success') {
      toast('Top up berhasil. Saldo diperbarui.', 'success');
      void load();
    }
  }, [toast, load]);

  const topup = async (amount: number) => {
    if (!amount || amount < 10_000) {
      toast('Minimal top up Rp10.000', 'error');
      return;
    }
    setToppingUp(true);
    try {
      const intent = await api.topup(amount, provider);
      if (intent.redirectUrl) {
        toast('Mengalihkan ke halaman pembayaran...', 'info');
        window.location.href = intent.redirectUrl;
      } else {
        toast('Transaksi dibuat. Selesaikan pembayaran di aplikasi penyedia.', 'info');
        void load();
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal top up', 'error');
    } finally {
      setToppingUp(false);
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="p-8">
        <EmptyState
          icon={<WalletIcon className="h-7 w-7" />}
          title="Masuk untuk membuka dompet"
          description="Dompet Sorai dipakai untuk tip, langganan, dan penarikan penghasilan."
          action={
            <Link href="/login">
              <Button variant="gradient">Masuk</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <PageContainer>
      <PageHeader title="Dompet" subtitle="Saldo, top up, dan riwayat transaksi" />

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-4 p-4">
          <Card className="relative overflow-hidden bg-gradient-to-br from-orange-500/20 via-card to-pink-500/15 p-5">
            <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-orange-500/20 blur-3xl" />
            <p className="text-xs text-muted-foreground">Saldo tersedia</p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight">
              {formatRupiah(wallet?.balance ?? '0')}
            </p>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span>Pendapatan seumur hidup: {formatRupiah(wallet?.lifetimeEarned ?? '0')}</span>
              <span>Mata uang: {wallet?.currency ?? 'IDR'}</span>
            </div>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="text-sm font-bold">Top up saldo</h2>
            <div className="flex flex-wrap gap-2">
              {TOPUP_PRESETS.map((amount) => (
                <Button
                  key={amount}
                  variant="outline"
                  size="sm"
                  disabled={toppingUp}
                  onClick={() => void topup(amount)}
                >
                  {formatRupiah(amount)}
                </Button>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Nominal lain"
                inputMode="numeric"
                value={customAmount}
                onChange={(event) => setCustomAmount(event.target.value.replace(/[^0-9]/g, ''))}
              />
              <Button
                variant="gradient"
                disabled={toppingUp}
                onClick={() => void topup(Number(customAmount))}
              >
                Top up
              </Button>
            </div>
            <select
              value={provider}
              onChange={(event) => setProvider(event.target.value as typeof provider)}
              className="w-full rounded-xl border border-border bg-input/60 px-3 py-2 text-sm outline-none"
            >
              <option value="midtrans">Midtrans (QRIS, VA, e-wallet)</option>
              <option value="xendit">Xendit (VA, e-wallet, retail)</option>
              <option value="stripe">Stripe (kartu global)</option>
            </select>
            <p className="text-[11px] text-muted-foreground">
              Di mode pengembangan tanpa kunci provider, top up disimulasikan otomatis agar alur
              monetisasi bisa diuji.
            </p>
          </Card>

          <Card className="p-4">
            <h2 className="mb-2 text-sm font-bold">Riwayat transaksi</h2>
            {transactions.length === 0 ? (
              <p className="text-xs text-muted-foreground">Belum ada transaksi.</p>
            ) : (
              <div className="divide-y divide-border/60">
                {transactions.map((tx) => {
                  const incoming =
                    tx.type === 'TOPUP' || tx.type === 'EARNING' || tx.type === 'REFUND';
                  return (
                    <div key={tx.id} className="flex items-center gap-3 py-2.5">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-full ${
                          incoming
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-red-500/15 text-red-400'
                        }`}
                      >
                        {incoming ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{tx.description ?? tx.type}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {timeAgo(tx.createdAt)} · {tx.provider} · {tx.status}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-semibold ${
                          incoming ? 'text-emerald-400' : 'text-foreground'
                        }`}
                      >
                        {incoming ? '+' : '-'}
                        {formatRupiah(tx.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {payouts.length > 0 ? (
            <Card className="p-4">
              <h2 className="mb-2 text-sm font-bold">Penarikan</h2>
              <div className="divide-y divide-border/60">
                {payouts.map((payout) => (
                  <div key={payout.id} className="flex items-center justify-between py-2 text-sm">
                    <div>
                      <p className="font-medium">{formatRupiah(payout.netAmount)}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {payout.bankName} ••••{payout.bankAccountNumber.slice(-4)} ·{' '}
                        {timeAgo(payout.createdAt)}
                      </p>
                    </div>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold">
                      {payout.status}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      )}
    </PageContainer>
  );
}
