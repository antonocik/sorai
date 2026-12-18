'use client';

import * as React from 'react';
import Link from 'next/link';
import { Gift, Sparkles } from 'lucide-react';
import { GIFT_CATALOG } from '@sorai/shared';
import { api } from '@/lib/api';
import { cn, formatRupiah } from '@/lib/utils';
import { useAuth, useToast } from './providers';
import { Button, Input } from './ui';

export const GiftPanel = ({
  receiverId,
  postId,
  liveStreamId,
  onSent,
}: {
  receiverId: string;
  postId?: string;
  liveStreamId?: string;
  onSent?: () => void;
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selected, setSelected] = React.useState(GIFT_CATALOG[0]!);
  const [customAmount, setCustomAmount] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [balance, setBalance] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!user) return;
    api
      .getWallet()
      .then((wallet) => setBalance(wallet.balance))
      .catch(() => undefined);
  }, [user]);

  const amount = customAmount ? Number(customAmount) : selected.price;

  const send = async () => {
    if (!user) {
      toast('Masuk dulu untuk mengirim hadiah', 'error');
      return;
    }
    if (!Number.isFinite(amount) || amount < 1000) {
      toast('Minimal hadiah Rp1.000', 'error');
      return;
    }
    setSending(true);
    try {
      await api.sendTip({
        receiverId,
        amount,
        message: message.trim() || undefined,
        postId,
        liveStreamId,
      });
      toast(`Hadiah ${formatRupiah(amount)} terkirim!`, 'success');
      setMessage('');
      setCustomAmount('');
      const wallet = await api.getWallet();
      setBalance(wallet.balance);
      onSent?.();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal mengirim hadiah', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/40 px-3 py-2 text-sm">
        <span className="text-muted-foreground">Saldo dompet</span>
        <span className="font-semibold">
          {balance !== null ? formatRupiah(balance) : '—'}{' '}
          <Link href="/wallet" className="text-xs text-primary hover:underline">
            Top up
          </Link>
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {GIFT_CATALOG.map((gift) => (
          <button
            key={gift.id}
            type="button"
            onClick={() => {
              setSelected(gift);
              setCustomAmount('');
            }}
            className={cn(
              'flex flex-col items-center gap-1 rounded-xl border px-1 py-2.5 text-center transition-colors',
              selected.id === gift.id && !customAmount
                ? 'border-primary bg-primary/10'
                : 'border-border hover:bg-secondary/60',
            )}
          >
            <span className="text-xl">{gift.emoji}</span>
            <span className="text-[10px] font-medium text-muted-foreground">{gift.name}</span>
            <span className="text-[10px] font-semibold">
              {new Intl.NumberFormat('id-ID', { notation: 'compact' }).format(gift.price)}
            </span>
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <Input
          inputMode="numeric"
          placeholder="Atau nominal lain (Rp)"
          value={customAmount}
          onChange={(event) => setCustomAmount(event.target.value.replace(/[^0-9]/g, ''))}
        />
        <Input
          placeholder="Pesan singkat (opsional)"
          maxLength={140}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </div>

      <Button
        variant="gradient"
        className="w-full"
        size="lg"
        onClick={() => void send()}
        disabled={sending}
      >
        {sending ? <Sparkles className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />}
        Kirim {formatRupiah(Number.isFinite(amount) ? amount : 0)}
      </Button>
      <p className="text-center text-[11px] text-muted-foreground">
        Kreator menerima 90% dari nilai hadiah. Sisanya biaya platform.
      </p>
    </div>
  );
};
