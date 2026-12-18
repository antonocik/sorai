import * as React from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { PayoutDTO, TransactionDTO, WalletDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { Card, Empty, Screen, Spinner, formatRupiah, timeAgo } from '@/components/ui';

const PRESETS = [25_000, 50_000, 100_000, 250_000, 500_000];

export default function WalletScreen() {
  const [wallet, setWallet] = React.useState<WalletDTO | null>(null);
  const [transactions, setTransactions] = React.useState<TransactionDTO[]>([]);
  const [payouts, setPayouts] = React.useState<PayoutDTO[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [toppingUp, setToppingUp] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [walletData, page, payoutList] = await Promise.all([
        api.getWallet(),
        api.getTransactions(),
        api.getPayouts(),
      ]);
      setWallet(walletData);
      setTransactions(page.items);
      setPayouts(payoutList);
    } catch (error) {
      Alert.alert('Gagal', error instanceof Error ? error.message : 'Tidak dapat memuat dompet');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const topup = async (amount: number) => {
    setToppingUp(true);
    try {
      const intent = await api.topup(amount, 'midtrans');
      if (intent.redirectUrl) {
        await Linking.openURL(intent.redirectUrl).catch(() => undefined);
      } else {
        Alert.alert('Transaksi dibuat', 'Selesaikan pembayaran di aplikasi penyedia.');
      }
      void load();
    } catch (error) {
      Alert.alert('Gagal', error instanceof Error ? error.message : 'Top up gagal');
    } finally {
      setToppingUp(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 bg-background">
        <Spinner label="Memuat dompet..." />
      </View>
    );
  }

  return (
    <Screen padded>
      <Card className="mt-4 bg-primary/10">
        <Text className="text-xs text-muted">Saldo tersedia</Text>
        <Text className="mt-1 text-3xl font-extrabold text-foreground">
          {formatRupiah(wallet?.balance ?? '0')}
        </Text>
        <Text className="mt-1 text-[11px] text-muted">
          Pendapatan seumur hidup {formatRupiah(wallet?.lifetimeEarned ?? '0')} · {wallet?.currency ?? 'IDR'}
        </Text>
      </Card>

      <Text className="mb-2 mt-5 text-sm font-bold text-foreground">Top up saldo</Text>
      <View className="flex-row flex-wrap gap-2">
        {PRESETS.map((amount) => (
          <Pressable
            key={amount}
            disabled={toppingUp}
            onPress={() => void topup(amount)}
            className="rounded-full border border-border px-4 py-2"
          >
            <Text className="text-xs font-bold text-foreground">{formatRupiah(amount)}</Text>
          </Pressable>
        ))}
      </View>
      <Text className="mt-2 text-[11px] text-muted">
        Mode pengembangan tanpa kunci provider akan menyimulasikan pembayaran.
      </Text>

      <Text className="mb-2 mt-5 text-sm font-bold text-foreground">Riwayat transaksi</Text>
      {transactions.length === 0 ? (
        <Empty title="Belum ada transaksi" />
      ) : (
        transactions.map((tx) => {
          const incoming = tx.type === 'TOPUP' || tx.type === 'EARNING' || tx.type === 'REFUND';
          return (
            <View key={tx.id} className="flex-row items-center gap-3 border-b border-border/60 py-2.5">
              <Ionicons
                name={incoming ? 'arrow-down-circle' : 'arrow-up-circle'}
                size={26}
                color={incoming ? '#34d399' : '#f87171'}
              />
              <View className="flex-1">
                <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>
                  {tx.description ?? tx.type}
                </Text>
                <Text className="text-[10px] text-muted">
                  {timeAgo(tx.createdAt)} · {tx.provider} · {tx.status}
                </Text>
              </View>
              <Text className={incoming ? 'text-sm font-bold text-emerald-400' : 'text-sm font-bold text-foreground'}>
                {incoming ? '+' : '-'}
                {formatRupiah(tx.amount)}
              </Text>
            </View>
          );
        })
      )}

      {payouts.length > 0 ? (
        <>
          <Text className="mb-2 mt-5 text-sm font-bold text-foreground">Penarikan</Text>
          {payouts.map((payout) => (
            <View key={payout.id} className="flex-row items-center justify-between border-b border-border/60 py-2.5">
              <View>
                <Text className="text-sm font-semibold text-foreground">
                  {formatRupiah(payout.netAmount)}
                </Text>
                <Text className="text-[10px] text-muted">
                  {payout.bankName} · {payout.status} · {timeAgo(payout.createdAt)}
                </Text>
              </View>
              <Ionicons name="cash-outline" size={20} color="#f59e0b" />
            </View>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
