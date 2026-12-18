import * as React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { PayoutDTO, TierDTO, TransactionDTO, WalletDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, Empty, Input, Screen, Spinner, formatRupiah, timeAgo } from '@/components/ui';

export default function StudioScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [wallet, setWallet] = React.useState<WalletDTO | null>(null);
  const [totalTips, setTotalTips] = React.useState('0');
  const [subscribers, setSubscribers] = React.useState(0);
  const [transactions, setTransactions] = React.useState<TransactionDTO[]>([]);
  const [tiers, setTiers] = React.useState<TierDTO[]>([]);
  const [payouts, setPayouts] = React.useState<PayoutDTO[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [tierName, setTierName] = React.useState('');
  const [tierPrice, setTierPrice] = React.useState('25000');
  const [tierBenefits, setTierBenefits] = React.useState('');

  const [amount, setAmount] = React.useState('50000');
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
      setSubscribers(overview.subscriberCount);
      setTransactions(overview.recentTransactions);
      setTiers(myTiers);
      setPayouts(payoutList);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [user]);

  React.useEffect(() => {
    void load();
  }, [load]);

  if (!user) {
    return (
      <Screen padded>
        <Empty
          icon="sparkles-outline"
          title="Masuk ke Studio Kreator"
          description="Kelola karya, langganan, dan penarikan penghasilan."
        />
        <Button label="Masuk" onPress={() => router.push('/login')} />
      </Screen>
    );
  }

  if (loading) {
    return (
      <View className="flex-1 bg-background">
        <Spinner label="Memuat studio..." />
      </View>
    );
  }

  return (
    <Screen padded>
      <View className="mt-3 flex-row flex-wrap gap-2">
        {[
          { label: 'Saldo', value: formatRupiah(wallet?.balance ?? '0') },
          { label: 'Total tip', value: formatRupiah(totalTips) },
          { label: 'Pelanggan', value: String(subscribers) },
        ].map((stat) => (
          <Card key={stat.label} className="min-w-[30%] flex-1 p-3">
            <Text className="text-[10px] text-muted">{stat.label}</Text>
            <Text className="mt-1 text-sm font-extrabold text-foreground">{stat.value}</Text>
          </Card>
        ))}
      </View>

      <Button
        label="Buat Karya Baru"
        className="mt-4"
        icon="add"
        onPress={() => router.push('/compose')}
      />

      <Text className="mb-2 mt-5 text-sm font-bold text-foreground">Transaksi terbaru</Text>
      {transactions.length === 0 ? (
        <Empty title="Belum ada transaksi" />
      ) : (
        transactions.slice(0, 8).map((tx) => (
          <View key={tx.id} className="flex-row items-center justify-between border-b border-border/60 py-2">
            <View className="flex-1">
              <Text className="text-xs font-semibold text-foreground" numberOfLines={1}>
                {tx.description ?? tx.type}
              </Text>
              <Text className="text-[10px] text-muted">
                {timeAgo(tx.createdAt)} · {tx.status}
              </Text>
            </View>
            <Text className="text-xs font-bold text-foreground">{formatRupiah(tx.amount)}</Text>
          </View>
        ))
      )}

      <Text className="mb-2 mt-5 text-sm font-bold text-foreground">Tier langganan</Text>
      {tiers.length === 0 ? (
        <Text className="mb-2 text-xs text-muted">Belum ada tier.</Text>
      ) : (
        tiers.map((tier) => (
          <Card key={tier.id} className="mb-2 border-amber-500/25">
            <Text className="text-sm font-bold text-foreground">
              {tier.name} · {formatRupiah(tier.priceAmount)}/bln
            </Text>
            <Text className="text-[11px] text-muted">
              {tier.subscriberCount ?? 0} pelanggan · {tier.benefits.join(', ')}
            </Text>
          </Card>
        ))
      )}
      <Card className="mt-2 gap-2">
        <Input placeholder="Nama tier" value={tierName} onChangeText={setTierName} />
        <Input
          placeholder="Harga per bulan"
          keyboardType="number-pad"
          value={tierPrice}
          onChangeText={(value) => setTierPrice(value.replace(/[^0-9]/g, ''))}
        />
        <Input
          placeholder="Benefit, pisahkan dengan koma"
          value={tierBenefits}
          onChangeText={setTierBenefits}
        />
        <Button
          label="Simpan tier"
          size="sm"
          onPress={async () => {
            if (!tierName.trim()) {
              Alert.alert('Nama kosong', 'Isi nama tier terlebih dahulu.');
              return;
            }
            try {
              await api.createTier({
                name: tierName.trim(),
                priceAmount: Number(tierPrice),
                benefits: tierBenefits
                  .split(',')
                  .map((item) => item.trim())
                  .filter(Boolean),
                badgeLabel: 'Member',
                badgeColor: '#f59e0b',
              });
              setTierName('');
              setTierBenefits('');
              void load();
              Alert.alert('Berhasil', 'Tier langganan dibuat.');
            } catch (error) {
              Alert.alert('Gagal', error instanceof Error ? error.message : 'Coba lagi');
            }
          }}
        />
      </Card>

      <Text className="mb-2 mt-5 text-sm font-bold text-foreground">Ajukan penarikan</Text>
      <Card className="gap-2">
        <Input
          placeholder="Jumlah penarikan"
          keyboardType="number-pad"
          value={amount}
          onChangeText={(value) => setAmount(value.replace(/[^0-9]/g, ''))}
        />
        <Input placeholder="Nama bank" value={bankName} onChangeText={setBankName} />
        <Input placeholder="Nama pemilik rekening" value={accountName} onChangeText={setAccountName} />
        <Input
          placeholder="Nomor rekening"
          keyboardType="number-pad"
          value={accountNumber}
          onChangeText={setAccountNumber}
        />
        <Button
          label="Ajukan penarikan"
          onPress={async () => {
            try {
              await api.withdraw({
                amount: Number(amount),
                bankName,
                bankAccountName: accountName,
                bankAccountNumber: accountNumber,
              });
              Alert.alert('Terkirim', 'Permintaan penarikan sedang diproses.');
              void load();
            } catch (error) {
              Alert.alert('Gagal', error instanceof Error ? error.message : 'Coba lagi');
            }
          }}
        />
      </Card>

      {payouts.length > 0 ? (
        <>
          <Text className="mb-2 mt-5 text-sm font-bold text-foreground">Riwayat penarikan</Text>
          {payouts.map((payout) => (
            <Pressable key={payout.id} className="flex-row justify-between border-b border-border/60 py-2">
              <Text className="text-xs text-foreground">{formatRupiah(payout.netAmount)}</Text>
              <Text className="text-[10px] text-muted">{payout.status}</Text>
            </Pressable>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
