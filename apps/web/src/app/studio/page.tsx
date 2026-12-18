'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  BadgeDollarSign,
  Crown,
  LayoutDashboard,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import type { PayoutDTO, TierDTO, TransactionDTO, WalletDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { formatRupiah, timeAgo } from '@/lib/utils';
import { useAuth, useToast } from '@/components/providers';
import { PostComposer } from '@/components/post-composer';
import { PageContainer, PageHeader, StatPill } from '@/components/widgets';
import { Button, Card, EmptyState, Input, Tabs, Textarea } from '@/components/ui';

export default function StudioPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = React.useState<'create' | 'dashboard' | 'tiers' | 'payout'>('create');
  const [wallet, setWallet] = React.useState<WalletDTO | null>(null);
  const [totalTips, setTotalTips] = React.useState('0');
  const [subscriberCount, setSubscriberCount] = React.useState(0);
  const [activeStreams, setActiveStreams] = React.useState(0);
  const [transactions, setTransactions] = React.useState<TransactionDTO[]>([]);
  const [tiers, setTiers] = React.useState<TierDTO[]>([]);
  const [payouts, setPayouts] = React.useState<PayoutDTO[]>([]);
  const [loading, setLoading] = React.useState(false);

  const [tierName, setTierName] = React.useState('');
  const [tierPrice, setTierPrice] = React.useState('25000');
  const [tierDescription, setTierDescription] = React.useState('');
  const [tierBenefits, setTierBenefits] = React.useState('');
  const [tierBadge, setTierBadge] = React.useState('Member');
  const [tierColor, setTierColor] = React.useState('#f59e0b');

  const [withdrawAmount, setWithdrawAmount] = React.useState('50000');
  const [bankName, setBankName] = React.useState('BCA');
  const [accountName, setAccountName] = React.useState('');
  const [accountNumber, setAccountNumber] = React.useState('');

  const load = React.useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [overview, myTiers, payoutList] = await Promise.all([
        api.getCreatorOverview(),
        api.getCreatorTiers(user.username),
        api.getPayouts(),
      ]);
      setWallet(overview.wallet);
      setTotalTips(overview.totalTips);
      setSubscriberCount(overview.subscriberCount);
      setActiveStreams(overview.activeStreams);
      setTransactions(overview.recentTransactions);
      setTiers(myTiers);
      setPayouts(payoutList);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal memuat data kreator', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  if (!authLoading && !user) {
    return (
      <div className="p-8">
        <EmptyState
          icon={<Sparkles className="h-7 w-7" />}
          title="Masuk ke Studio Kreator"
          description="Unggah karya, kelola langganan, dan tarik penghasilanmu."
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
      <PageHeader title="Studio Kreator" subtitle="Kelola karya dan monetisasi" />
      <Tabs
        value={tab}
        onChange={(value) => setTab(value as typeof tab)}
        tabs={[
          { value: 'create', label: 'Buat', icon: <Upload className="h-3.5 w-3.5" /> },
          { value: 'dashboard', label: 'Dasbor', icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
          { value: 'tiers', label: 'Langganan', icon: <Crown className="h-3.5 w-3.5" /> },
          { value: 'payout', label: 'Penarikan', icon: <Wallet className="h-3.5 w-3.5" /> },
        ]}
        className="px-2"
      />

      {tab === 'create' ? (
        <div>
          <PostComposer onCreated={() => void load()} autoFocus />
          <div className="space-y-3 p-4">
            <Card className="p-4">
              <h2 className="text-sm font-bold">Format yang didukung</h2>
              <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                <li>• Teks & utas hingga 500 karakter, hashtag, mention, polling.</li>
                <li>• Carousel hingga 10 foto dengan swipe dan rasio fleksibel.</li>
                <li>• Video 16:9 dan Shorts 9:16 — transcoding HLS otomatis 360p/720p/1080p.</li>
                <li>• Live streaming RTMP → HLS dari OBS atau kamera HP.</li>
              </ul>
            </Card>
            <Link href="/live">
              <Card className="flex items-center justify-between p-4 transition-colors hover:border-red-500/40">
                <div>
                  <p className="text-sm font-bold">Mulai siaran langsung</p>
                  <p className="text-xs text-muted-foreground">
                    Dapatkan stream key dan mulai live dalam hitungan detik.
                  </p>
                </div>
                <Button variant="outline" size="sm">
                  Buka Live
                </Button>
              </Card>
            </Link>
          </div>
        </div>
      ) : tab === 'dashboard' ? (
        <div className="space-y-4 p-4">
          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatPill label="Saldo" value={formatRupiah(wallet?.balance ?? '0')} />
                <StatPill label="Total tip" value={formatRupiah(totalTips)} />
                <StatPill label="Pelanggan" value={String(subscriberCount)} />
                <StatPill label="Live aktif" value={String(activeStreams)} tone="live" />
              </div>
              <Card className="p-4">
                <h2 className="mb-2 flex items-center gap-2 text-sm font-bold">
                  <BadgeDollarSign className="h-4 w-4 text-emerald-400" /> Transaksi terbaru
                </h2>
                {transactions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Belum ada transaksi.</p>
                ) : (
                  <div className="divide-y divide-border/60">
                    {transactions.map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between py-2 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{tx.description ?? tx.type}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {timeAgo(tx.createdAt)} · {tx.status}
                          </p>
                        </div>
                        <span
                          className={
                            tx.type === 'EARNING' || tx.type === 'TOPUP'
                              ? 'font-semibold text-emerald-400'
                              : 'font-semibold text-muted-foreground'
                          }
                        >
                          {tx.type === 'EARNING' || tx.type === 'TOPUP' ? '+' : '-'}
                          {formatRupiah(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      ) : tab === 'tiers' ? (
        <div className="space-y-4 p-4">
          <Card className="space-y-3 p-4">
            <h2 className="text-sm font-bold">Buat tier langganan</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                placeholder="Nama tier"
                value={tierName}
                onChange={(event) => setTierName(event.target.value)}
              />
              <Input
                placeholder="Harga per bulan"
                inputMode="numeric"
                value={tierPrice}
                onChange={(event) => setTierPrice(event.target.value.replace(/[^0-9]/g, ''))}
              />
            </div>
            <Input
              placeholder="Deskripsi singkat"
              value={tierDescription}
              onChange={(event) => setTierDescription(event.target.value)}
            />
            <Textarea
              placeholder="Benefit, pisahkan dengan koma"
              value={tierBenefits}
              onChange={(event) => setTierBenefits(event.target.value)}
              className="min-h-[64px]"
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                placeholder="Label badge"
                value={tierBadge}
                onChange={(event) => setTierBadge(event.target.value)}
              />
              <Input
                placeholder="#f59e0b"
                value={tierColor}
                onChange={(event) => setTierColor(event.target.value)}
              />
            </div>
            <Button
              variant="gradient"
              onClick={async () => {
                if (!tierName.trim()) {
                  toast('Nama tier wajib diisi', 'error');
                  return;
                }
                try {
                  await api.createTier({
                    name: tierName.trim(),
                    description: tierDescription.trim() || undefined,
                    priceAmount: Number(tierPrice),
                    benefits: tierBenefits
                      .split(',')
                      .map((item) => item.trim())
                      .filter(Boolean),
                    badgeLabel: tierBadge.trim() || 'Member',
                    badgeColor: tierColor,
                  });
                  toast('Tier dibuat', 'success');
                  setTierName('');
                  setTierDescription('');
                  setTierBenefits('');
                  void load();
                } catch (error) {
                  toast(error instanceof Error ? error.message : 'Gagal membuat tier', 'error');
                }
              }}
            >
              <Plus className="h-4 w-4" /> Simpan tier
            </Button>
          </Card>

          {tiers.length === 0 ? (
            <EmptyState
              title="Belum ada tier"
              description="Buat tier pertama untuk mulai monetisasi."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {tiers.map((tier) => (
                <Card key={tier.id} className="p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-bold">
                        {tier.name}
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold text-black"
                          style={{ backgroundColor: tier.badgeColor }}
                        >
                          {tier.badgeLabel}
                        </span>
                      </p>
                      <p className="text-lg font-extrabold text-amber-300">
                        {formatRupiah(tier.priceAmount)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Nonaktifkan tier ${tier.name}?`)) return;
                        await api.deleteTier(tier.id).catch(() => undefined);
                        void load();
                      }}
                      className="text-muted-foreground hover:text-red-400"
                      aria-label="Hapus tier"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {tier.subscriberCount ?? 0} pelanggan aktif
                  </p>
                  <ul className="mt-2 space-y-1 text-xs text-foreground/80">
                    {tier.benefits.map((benefit) => (
                      <li key={benefit}>• {benefit}</li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 p-4">
          <Card className="space-y-3 p-4">
            <h2 className="text-sm font-bold">Ajukan penarikan</h2>
            <p className="text-xs text-muted-foreground">
              Saldo tersedia: {formatRupiah(wallet?.balance ?? '0')} · Minimal Rp50.000
            </p>
            <Input
              placeholder="Jumlah"
              inputMode="numeric"
              value={withdrawAmount}
              onChange={(event) => setWithdrawAmount(event.target.value.replace(/[^0-9]/g, ''))}
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                placeholder="Nama bank"
                value={bankName}
                onChange={(event) => setBankName(event.target.value)}
              />
              <Input
                placeholder="Nama pemilik rekening"
                value={accountName}
                onChange={(event) => setAccountName(event.target.value)}
              />
            </div>
            <Input
              placeholder="Nomor rekening"
              value={accountNumber}
              onChange={(event) => setAccountNumber(event.target.value)}
            />
            <Button
              variant="gradient"
              onClick={async () => {
                try {
                  await api.withdraw({
                    amount: Number(withdrawAmount),
                    bankName,
                    bankAccountName: accountName,
                    bankAccountNumber: accountNumber,
                  });
                  toast('Permintaan penarikan dikirim', 'success');
                  void load();
                } catch (error) {
                  toast(error instanceof Error ? error.message : 'Gagal menarik saldo', 'error');
                }
              }}
            >
              Ajukan penarikan
            </Button>
          </Card>

          <Card className="p-4">
            <h2 className="mb-2 text-sm font-bold">Riwayat penarikan</h2>
            {payouts.length === 0 ? (
              <p className="text-xs text-muted-foreground">Belum ada penarikan.</p>
            ) : (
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
            )}
          </Card>
        </div>
      )}
    </PageContainer>
  );
}
